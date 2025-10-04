
// This file is used to declare global types for libraries loaded via CDN.

// A more specific type for the PDF page object
export interface PDFPageProxy {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: any }) => { promise: Promise<void> };
}

// A more specific type for the PDF document proxy object
export interface PDFDocumentProxy {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PDFPageProxy>;
  destroy: () => void;
}


// Declare the pdfjsLib object on the global window scope for TypeScript
declare global {
  const pdfjsLib: {
    GlobalWorkerOptions: {
      workerSrc: string;
    };
    getDocument: (src: string | Uint8Array | { data: Uint8Array }) => {
      promise: Promise<PDFDocumentProxy>;
    };
  };
}

// This export is necessary to ensure the file is treated as a module.
export {};
