
// FIX: Removed self-import of 'Era' which caused a name conflict.
export interface Era {
  name: string;
  year: number;
  promptDetail: string;
}

export interface TransformedImage {
  year: number;
  name: string;
  imageUrl: string | null;
  isLoading: boolean;
  error: string | null;
}

export type Environment = 'INDIAN' | 'FOREIGN';

export type BackgroundOption = 'KEEP' | 'CHANGE';