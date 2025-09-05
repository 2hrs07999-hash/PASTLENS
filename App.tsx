import React, { useState, useCallback, useEffect } from 'react';
import { Header } from './components/Header';
import { ImageUploader } from './components/ImageUploader';
import { EraSelector } from './components/EraSelector';
import { EnvironmentSelector } from './components/EnvironmentSelector';
import { BackgroundSelector } from './components/BackgroundSelector';
import { ImageDisplay } from './components/ImageDisplay';
import { ERAS } from './constants';
import { editImage, analyzeImage } from './services/geminiService';
import type { Era, TransformedImage, Environment, BackgroundOption } from './types';

function App() {
  const [originalImage, setOriginalImage] = useState<{ base64: string; mimeType: string; } | null>(null);
  const [selectedEras, setSelectedEras] = useState<Era[]>([]);
  const [transformedImages, setTransformedImages] = useState<TransformedImage[]>([]);
  const [selectedEnv, setSelectedEnv] = useState<Environment>('FOREIGN');
  const [backgroundOption, setBackgroundOption] = useState<BackgroundOption>('CHANGE');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [personDescription, setPersonDescription] = useState<string>('a person');
  const [isApiKeyMissing, setIsApiKeyMissing] = useState(false);

  useEffect(() => {
    if (!process.env.API_KEY) {
      console.error("API_KEY environment variable is not set!");
      setIsApiKeyMissing(true);
    }
  }, []);

  const handleImageUpload = (base64: string, mimeType: string) => {
    setOriginalImage({ base64, mimeType });
    setTransformedImages([]);
    setSelectedEras([]);
    setPersonDescription('a person'); // Reset description
  };

  const handleEraToggle = (era: Era) => {
    setSelectedEras(prev =>
      prev.some(e => e.year === era.year)
        ? prev.filter(e => e.year !== era.year)
        : [...prev, era]
    );
  };

  const constructPrompt = (era: Era, environment: Environment, description: string, bgOption: BackgroundOption): string => {
    const location = environment === 'INDIAN' ? 'in India' : '';
    const backgroundInstruction = bgOption === 'KEEP'
      ? "The background of the original photo MUST be preserved exactly. DO NOT change the background elements or setting."
      : "The background should be creatively changed to convincingly match the atmosphere and setting of the selected era.";

    return `Transform this photo of ${description} to look like it was taken in the ${era.name} ${location}. The style should be: ${era.promptDetail}. ${backgroundInstruction} The person in the photo should look like they are from ${environment === 'INDIAN' ? 'India' : 'a foreign country'}. Maintain the original person's facial features and identity.`;
  };

  const processImageForEra = async (era: Era, description: string) => {
    if (!originalImage) return;

    setTransformedImages(prev =>
      prev.map(img =>
        img.year === era.year ? { ...img, isLoading: true, error: null } : img
      )
    );

    try {
      const prompt = constructPrompt(era, selectedEnv, description, backgroundOption);
      const resultBase64 = await editImage(originalImage.base64, originalImage.mimeType, prompt);
      const imageUrl = `data:${originalImage.mimeType};base64,${resultBase64}`;
      setTransformedImages(prev =>
        prev.map(img =>
          img.year === era.year ? { ...img, imageUrl, isLoading: false, error: null } : img
        )
      );
    } catch (error) {
      console.error(`Failed to transform image for era ${era.year}:`, error);
      setTransformedImages(prev =>
        prev.map(img =>
          img.year === era.year ? { ...img, isLoading: false, error: 'Failed to generate image.' } : img
        )
      );
    }
  };

  const startTransformation = useCallback(async () => {
    if (!originalImage || selectedEras.length === 0) return;

    setIsAnalyzing(true);
    let description = 'a person';
    try {
      description = await analyzeImage(originalImage.base64, originalImage.mimeType);
      setPersonDescription(description);
    } catch (error) {
      console.error("Failed to analyze image, using default description.", error);
    } finally {
      setIsAnalyzing(false);
    }
    
    setIsProcessing(true);
    const initialImages = selectedEras.map(era => ({
      year: era.year,
      name: era.name,
      imageUrl: null,
      isLoading: true,
      error: null,
    }));
    setTransformedImages(initialImages);

    // Process sequentially to avoid rate limits
    for (const era of selectedEras) {
      await processImageForEra(era, description);
    }

    setIsProcessing(false);
  }, [originalImage, selectedEras, selectedEnv, backgroundOption]);

  const handleRegenerate = useCallback(async (year: number) => {
    const eraToRegenerate = ERAS.find(era => era.year === year);
    if (eraToRegenerate) {
      // Use the already analyzed person description from state
      await processImageForEra(eraToRegenerate, personDescription);
    }
  }, [originalImage, selectedEnv, personDescription, backgroundOption]);
  
  const handleDownload = (imageUrl: string, name: string) => {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `pastlens_${name.toLowerCase().replace(' ', '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getButtonText = () => {
    if (isAnalyzing) return 'Analyzing Person...';
    if (isProcessing) return 'Creating Your Timeline...';
    return 'Travel Through Time';
  };

  if (isApiKeyMissing) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center bg-red-100 border-2 border-red-500 text-red-800 rounded-lg p-8 max-w-2xl shadow-lg">
          <h1 className="text-3xl font-bold mb-4">Configuration Error</h1>
          <p className="text-lg">The <strong>Gemini API Key</strong> is missing.</p>
          <p className="mt-2">Please ensure you have set up your API_KEY as an environment variable to use this application. If you are running this locally or deploying it, refer to the platform's documentation on how to set environment variables.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-8">
        <Header />
        
        <main className="flex flex-col items-center space-y-12">
          <section className="w-full max-w-4xl flex flex-col items-center space-y-6">
            <h2 className="text-center text-2xl font-bold text-stone-700">1. Upload Your Photo</h2>
            {!originalImage && <ImageUploader onImageUpload={handleImageUpload} />}
          </section>

          {originalImage && (
            <>
              <section className="w-full max-w-4xl flex flex-col items-center space-y-6">
                <div className="flex flex-col sm:flex-row gap-6">
                    <EnvironmentSelector
                      selectedEnv={selectedEnv}
                      onEnvChange={setSelectedEnv}
                      disabled={isProcessing || isAnalyzing}
                    />
                    <BackgroundSelector
                      selectedOption={backgroundOption}
                      onOptionChange={setBackgroundOption}
                      disabled={isProcessing || isAnalyzing}
                    />
                </div>
              </section>

              <section className="w-full max-w-4xl flex flex-col items-center space-y-6">
                 <EraSelector
                  eras={ERAS}
                  selectedEras={selectedEras}
                  onEraToggle={handleEraToggle}
                  disabled={isProcessing || isAnalyzing}
                />
              </section>

              <section className="w-full max-w-4xl flex flex-col items-center space-y-6">
                <button
                  onClick={startTransformation}
                  disabled={isProcessing || isAnalyzing || selectedEras.length === 0}
                  className="px-8 py-4 bg-amber-800 text-white font-bold text-xl rounded-lg shadow-lg hover:bg-amber-900 transition-all duration-300 disabled:bg-stone-400 disabled:cursor-not-allowed transform hover:scale-105"
                >
                  {getButtonText()}
                </button>
              </section>
            </>
          )}

          {transformedImages.length > 0 && (
            <section className="w-full">
              <ImageDisplay
                originalImageSrc={originalImage ? `data:${originalImage.mimeType};base64,${originalImage.base64}` : null}
                transformedImages={transformedImages}
                onRegenerate={handleRegenerate}
                onDownload={handleDownload}
              />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;