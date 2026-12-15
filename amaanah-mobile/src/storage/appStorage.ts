import AsyncStorage from '@react-native-async-storage/async-storage';

// AsyncStorage persists to disk on iOS and Android and falls back to
// window.localStorage on web, so saved history survives app restarts everywhere.
export const appStorage = {
  getItem(key: string): Promise<string | null> {
    return AsyncStorage.getItem(key);
  },
  setItem(key: string, value: string): Promise<void> {
    return AsyncStorage.setItem(key, value);
  },
};
