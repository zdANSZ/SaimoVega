import {KeplerFileSystem} from '@amazon-devices/kepler-file-system';

/**
 * Arquivos do app em /data (privado, sobrevive a reinício e atualização; some
 * na desinstalação). Para o que é grande demais para o armazém (canais das listas).
 */
const caminho = (nome: string) => `/data/${nome.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

export const Arquivos = {
  async ler(nome: string): Promise<string | null> {
    try {
      if (!(await KeplerFileSystem.exists(caminho(nome)))) return null;
      return await KeplerFileSystem.readFileAsString(caminho(nome), 'UTF-8');
    } catch {
      return null;
    }
  },
  async gravar(nome: string, texto: string): Promise<boolean> {
    try {
      await KeplerFileSystem.writeStringToFile(caminho(nome), texto, 'UTF-8');
      return true;
    } catch {
      return false;
    }
  },
  async apagar(nome: string): Promise<void> {
    try {
      if (await KeplerFileSystem.exists(caminho(nome))) await KeplerFileSystem.removeFile(caminho(nome));
    } catch {
      // segue
    }
  },
};
