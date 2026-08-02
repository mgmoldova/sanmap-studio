import { SanMapAPI } from './index';

declare global {
  interface Window {
    sanMapApi: SanMapAPI;
  }
}
