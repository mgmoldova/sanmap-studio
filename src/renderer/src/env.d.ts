import { SanMapAPI } from '../../preload';

declare global {
  interface Window {
    sanMapApi: SanMapAPI;
  }
}

export {};
