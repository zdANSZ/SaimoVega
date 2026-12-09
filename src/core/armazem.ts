import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage';

/** Armazenamento local do app (sobrevive ao fechar). Falha de leitura vira nulo. */
export const armazem = {
  async ler(chave: string): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(chave);
    } catch {
      return null;
    }
  },
  async gravar(chave: string, valor: string): Promise<void> {
    try {
      await AsyncStorage.setItem(chave, valor);
    } catch {
      // segue: o valor vale só nesta abertura
    }
  },
  async apagar(chave: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(chave);
    } catch {
      // segue
    }
  },
};
