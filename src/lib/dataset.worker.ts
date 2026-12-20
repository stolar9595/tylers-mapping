import { readDatasetFile } from "./dataset-file";

self.onmessage = async ({ data }: MessageEvent<{ file: File; serialize: boolean }>) => {
  try {
    const result = await readDatasetFile(data.file);
    self.postMessage({ value: data.serialize ? JSON.stringify(result) : result });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Cannot read dataset." });
  }
};
