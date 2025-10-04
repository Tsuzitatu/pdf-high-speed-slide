import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { PDFDocumentProxy } from './types';
import { UploadIcon, PlayIcon, PauseIcon, SpeedIcon, FileIcon, ChevronDownIcon, ChevronUpIcon, DownloadIcon, SpinnerIcon, EnterFullscreenIcon, ExitFullscreenIcon, ChevronLeftIcon, ChevronRightIcon } from './components/Icons';

// --- Helper Component: SlideshowPage ---
// Displays a pre-rendered page image for smoother and faster playback.
interface SlideshowPageProps {
  imageUrl: string | null;
}

const SlideshowPage: React.FC<SlideshowPageProps> = ({ imageUrl }) => {
  if (!imageUrl) {
    return (
      <div className="relative w-full h-full flex items-center justify-center">
        <div className="animate-pulse rounded-md bg-slate-700 w-full h-full"></div>
      </div>
    );
  }
  
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <img
        src={imageUrl}
        alt="PDF Page"
        className="max-w-full max-h-full object-contain shadow-2xl shadow-black/50 rounded-lg"
      />
    </div>
  );
};


// --- Main Application Component ---
const App: React.FC = () => {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [cachedPageImages, setCachedPageImages] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [numPages, setNumPages] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(200); // ms delay
  const [loadingState, setLoadingState] = useState({ active: false, message: ''});
  const [error, setError] = useState<string | null>(null);
  const [isControlsVisible, setIsControlsVisible] = useState<boolean>(true);
  const [isVideoRendering, setIsVideoRendering] = useState<boolean>(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState<boolean>(false);


  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);


  // Load, pre-render, and cache PDF pages as images
  useEffect(() => {
    if (!pdfFile) return;

    const loadPdf = async () => {
      setLoadingState({ active: true, message: 'Reading file...' });
      setError(null);
      
      // Cleanup previous PDF instance if it exists
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
      
      setCachedPageImages([]);
      setNumPages(0);
      setCurrentPage(1);
      
      try {
        const reader = new FileReader();
        reader.onload = async (e) => {
          if (!e.target?.result) {
            setError('Failed to read file.');
            setLoadingState({ active: false, message: '' });
            return;
          }
          const typedArray = new Uint8Array(e.target.result as ArrayBuffer);
          setLoadingState({ active: true, message: 'Loading PDF document...' });
          
          const loadingTask = pdfjsLib.getDocument({ data: typedArray });
          const doc = await loadingTask.promise;
          pdfDocRef.current = doc;
          
          setNumPages(doc.numPages);
          
          // Pre-render pages and cache image data URLs for high-speed playback
          const pageImageUrls: string[] = [];
          const offscreenCanvas = document.createElement('canvas');
          const offscreenContext = offscreenCanvas.getContext('2d');

          if (!offscreenContext) {
            setError('Could not create an offscreen canvas context to render PDF.');
            setLoadingState({ active: false, message: '' });
            return;
          }

          for (let i = 1; i <= doc.numPages; i++) {
              setLoadingState({ active: true, message: `Rendering page ${i} of ${doc.numPages}...` });
              const page = await doc.getPage(i);
              const scale = 2.0; // Higher scale for better quality
              const viewport = page.getViewport({ scale });
              
              offscreenCanvas.height = viewport.height;
              offscreenCanvas.width = viewport.width;

              const renderContext = {
                canvasContext: offscreenContext,
                viewport: viewport,
              };

              await page.render(renderContext).promise;
              // Use JPEG for smaller memory footprint compared to PNG
              const imageUrl = offscreenCanvas.toDataURL('image/jpeg', 0.92);
              pageImageUrls.push(imageUrl);
          }
          
          setCachedPageImages(pageImageUrls);
          setLoadingState({ active: false, message: '' });

          // Clean up the large PDF object from memory after we have our images
          doc.destroy();
          pdfDocRef.current = null;
        };
        reader.onerror = () => {
            setError("Error reading the file.");
            setLoadingState({ active: false, message: '' });
        }
        reader.readAsArrayBuffer(pdfFile);
      } catch (err: any) {
        setError(`Error loading PDF: ${err.message}`);
        setLoadingState({ active: false, message: '' });
      }
    };

    loadPdf();

    // Cleanup on component unmount or new file
    return () => {
        if (pdfDocRef.current) {
            pdfDocRef.current.destroy();
            pdfDocRef.current = null;
        }
    }
  }, [pdfFile]);

  // Slideshow interval logic
  useEffect(() => {
    if (!isPlaying || numPages === 0 || loadingState.active) {
      return;
    }

    const intervalId = setInterval(() => {
      setCurrentPage((prevPage) => (prevPage % numPages) + 1);
    }, speed);

    return () => clearInterval(intervalId);
  }, [isPlaying, numPages, speed, loadingState.active]);
  
  // Lock body scroll when in browser-fullscreen mode to prevent double scrollbars
  useEffect(() => {
    if (isBrowserFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }

    // Cleanup function to ensure scroll is restored
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [isBrowserFullscreen]);


  const goToPreviousPage = useCallback(() => {
    setIsPlaying(false);
    setCurrentPage((prev) => (prev === 1 ? numPages : prev - 1));
  }, [numPages]);

  const goToNextPage = useCallback(() => {
    setIsPlaying(false);
    setCurrentPage((prev) => (prev === numPages ? 1 : prev + 1));
  }, [numPages]);
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (cachedPageImages.length === 0) return;

        switch (e.key) {
            case ' ':
                e.preventDefault();
                setIsPlaying((prev) => !prev);
                break;
            case 'ArrowLeft':
                goToPreviousPage();
                break;
            case 'ArrowRight':
                goToNextPage();
                break;
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cachedPageImages.length, goToPreviousPage, goToNextPage]);


  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setPdfFile(file);
    } else {
        setError("Please select a valid PDF file.");
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };
  
  const toggleBrowserFullscreen = () => {
    setIsBrowserFullscreen(prev => !prev);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsPlaying(false);
    setCurrentPage(Number(e.target.value));
  };
  
  const handleCreateVideo = async () => {
    if (isVideoRendering || cachedPageImages.length === 0) return;

    setIsVideoRendering(true);
    setError(null);

    try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error("Could not get canvas context.");
        }

        // Use the dimensions of the first page for the video
        const firstImage = new Image();
        firstImage.src = cachedPageImages[0];
        await new Promise((resolve, reject) => { 
            firstImage.onload = resolve;
            firstImage.onerror = reject;
        });
        
        canvas.width = firstImage.width;
        canvas.height = firstImage.height;

        const frameRate = 1000 / speed;
        const stream = canvas.captureStream(frameRate);
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });

        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                chunks.push(e.data);
            }
        };

        recorder.onstop = () => {
            const blob = new Blob(chunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${pdfFile?.name.replace(/\.pdf$/i, '') || 'slideshow'}.webm`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setIsVideoRendering(false);
        };

        recorder.start();

        for (const imageUrl of cachedPageImages) {
            const img = new Image();
            img.src = imageUrl;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            await new Promise(resolve => setTimeout(resolve, speed));
        }

        recorder.stop();

    } catch (err: any) {
        setError(`Failed to create video: ${err.message}`);
        setIsVideoRendering(false);
    }
  };

  const currentImageUrl = cachedPageImages[currentPage - 1] || null;

  return (
    <div
      ref={containerRef}
      className={`w-full flex flex-col items-center justify-center font-sans ${
        isBrowserFullscreen
          ? 'fixed inset-0 z-40 bg-slate-900 p-2'
          : 'min-h-screen bg-slate-800/50 from-slate-900 to-slate-800 p-4'
      }`}
    >
      <input
        type="file"
        accept="application/pdf"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
      />

      {error && (
        <div className="absolute top-4 bg-red-500 text-white p-3 rounded-lg shadow-lg animate-pulse" onClick={() => setError(null)}>
            {error}
        </div>
      )}

      {!pdfFile && (
        <div className="text-center">
          <h1 className="text-4xl font-bold text-sky-300 mb-2">PDF High-Speed Slideshow</h1>
          <p className="text-slate-400 mb-8">Upload a PDF to begin the high-speed viewing experience.</p>
          <button
            onClick={handleUploadClick}
            className="px-8 py-4 bg-sky-500 text-white font-semibold rounded-full hover:bg-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:ring-offset-2 focus:ring-offset-slate-900 transition-all duration-300 ease-in-out transform hover:scale-105 flex items-center gap-3"
          >
            <UploadIcon className="w-6 h-6" />
            Upload PDF
          </button>
        </div>
      )}

      {loadingState.active && (
        <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-sky-400 mx-auto"></div>
            <p className="mt-4 text-slate-300">{loadingState.message}</p>
        </div>
      )}

      {cachedPageImages.length > 0 && !loadingState.active && (
        <>
          <div className={`w-full h-full flex-1 flex flex-col gap-4 ${isBrowserFullscreen ? '' : 'max-w-7xl max-h-[calc(100vh-40px)]'}`}>
            <div className="flex-1 min-h-0">
               <SlideshowPage imageUrl={currentImageUrl} />
            </div>
          </div>

          <div className={`fixed bottom-4 left-1/2 -translate-x-1/2 w-full max-w-4xl px-4 transition-transform duration-300 ease-in-out ${isControlsVisible ? 'translate-y-0' : 'translate-y-[150%]'}`}>
              <div className="bg-slate-900/50 backdrop-blur-lg border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col gap-3">
                  <input
                      type="range"
                      min="1"
                      max={numPages}
                      value={currentPage}
                      onChange={handleSeek}
                      className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
                      aria-label="Seek through pages"
                  />
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                          <FileIcon className="w-6 h-6 text-sky-400 flex-shrink-0" />
                          <p className="text-sm text-slate-300 truncate" title={pdfFile?.name}>{pdfFile?.name}</p>
                      </div>
                      <div className="flex items-center gap-x-3 gap-y-2 flex-wrap justify-end">
                        <button
                          onClick={goToPreviousPage}
                          className="p-2 rounded-full text-slate-200 hover:bg-slate-700 transition-colors"
                          title="Previous Page (Left Arrow)"
                          aria-label="Go to Previous Page"
                        >
                          <ChevronLeftIcon className="w-6 h-6" />
                        </button>
                        <button
                          onClick={() => setIsPlaying(!isPlaying)}
                          className="p-2 rounded-full text-slate-200 hover:bg-slate-700 transition-colors"
                          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                          aria-label={isPlaying ? 'Pause Slideshow' : 'Play Slideshow'}
                        >
                          {isPlaying ? <PauseIcon className="w-8 h-8 text-sky-400" /> : <PlayIcon className="w-8 h-8 text-green-400" />}
                        </button>
                        <button
                          onClick={goToNextPage}
                          className="p-2 rounded-full text-slate-200 hover:bg-slate-700 transition-colors"
                          title="Next Page (Right Arrow)"
                          aria-label="Go to Next Page"
                        >
                          <ChevronRightIcon className="w-6 h-6" />
                        </button>

                        <div className="w-px h-6 bg-slate-700"></div>

                        <div className="flex items-center gap-2">
                            <SpeedIcon className="w-5 h-5 text-slate-400" />
                            <input
                                type="range"
                                min="50"
                                max="1000"
                                step="50"
                                value={speed}
                                onChange={(e) => setSpeed(Number(e.target.value))}
                                className="w-24 cursor-pointer accent-sky-500"
                                aria-label="Playback speed"
                            />
                        </div>
                        <div className="text-sm font-mono bg-slate-800 px-3 py-1 rounded-md text-sky-300 min-w-[70px] text-center">
                          {currentPage} / {numPages}
                        </div>
                        <button onClick={handleUploadClick} className="text-sm bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-2 rounded-md transition-colors">New PDF</button>
                        <button 
                            onClick={handleCreateVideo} 
                            disabled={isVideoRendering}
                            className="text-sm bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white px-3 py-2 rounded-md transition-colors flex items-center gap-2"
                            title="Download as video"
                          >
                            {isVideoRendering ? (
                                <>
                                    <SpinnerIcon className="w-4 h-4 animate-spin" />
                                    <span>Rendering...</span>
                                </>
                            ) : (
                                <>
                                    <DownloadIcon className="w-4 h-4" />
                                    <span>Video</span>
                                </>
                            )}
                        </button>
                        <button
                          onClick={toggleBrowserFullscreen}
                          className="p-2 rounded-full text-slate-200 hover:bg-slate-700 transition-colors"
                          title={isBrowserFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                          aria-label={isBrowserFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                        >
                          {isBrowserFullscreen ? <ExitFullscreenIcon className="w-6 h-6 text-sky-400" /> : <EnterFullscreenIcon className="w-6 h-6 text-sky-400" />}
                        </button>
                      </div>
                  </div>
              </div>
            </div>

            <button
              onClick={() => setIsControlsVisible(!isControlsVisible)}
              className="fixed bottom-4 right-4 bg-slate-800/80 backdrop-blur-sm text-white p-3 rounded-full hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:ring-offset-2 focus:ring-offset-slate-900 transition-all z-50 shadow-lg"
              title={isControlsVisible ? 'Hide Controls' : 'Show Controls'}
              aria-label={isControlsVisible ? 'Hide Controls' : 'Show Controls'}
            >
              {isControlsVisible ? <ChevronDownIcon className="w-6 h-6" /> : <ChevronUpIcon className="w-6 h-6" />}
            </button>
        </>
      )}
    </div>
  );
};

export default App;