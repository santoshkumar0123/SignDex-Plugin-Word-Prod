import * as React from "react";
import * as pdfjsLib from "pdfjs-dist";

// Point to the local worker in the assets folder
pdfjsLib.GlobalWorkerOptions.workerSrc = "/assets/pdf.worker.min.js";

export interface IPageThumbnail {
  pageNumber: number;
  dataUrl: string;
}

interface IPdfThumbnailsProps {
  base64Data: string;
  currentPage: number;
  onSelectPage: (page: number) => void;
  onThumbnailsReady?: (thumbs: IPageThumbnail[]) => void;
}

export const PdfThumbnails: React.FC<IPdfThumbnailsProps> = ({ 
  base64Data, 
  currentPage, 
  onSelectPage,
  onThumbnailsReady 
}) => {
  const [thumbnails, setThumbnails] = React.useState<IPageThumbnail[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    const generateThumbs = async () => {
      console.log("🔍 [PdfThumbnails] 1. Base64 data received length:", base64Data ? base64Data.length : 0);
      if (!base64Data) {
        console.warn("🔍 [PdfThumbnails] Base64 data is empty!");
        return;
      }

      try {
        const loadingTask = pdfjsLib.getDocument({ url: base64Data });
        console.log("🔍 [PdfThumbnails] 2. Loading PDF document...");
        const pdf = await loadingTask.promise;
        console.log("🔍 [PdfThumbnails] 3. PDF loaded. Pages:", pdf.numPages);

        const thumbs: IPageThumbnail[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          if (!isMounted) return;
          const page = await pdf.getPage(i);
          console.log(`🔍 [PdfThumbnails] 4. Rendering thumbnail for page ${i}`);
          const viewport = page.getViewport({ scale: 0.3 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport }).promise;
            thumbs.push({ pageNumber: i, dataUrl: canvas.toDataURL("image/png") });
            console.log(`🔍 [PdfThumbnails] 5. Thumbnail ${i} generated`);
          }
        }

        if (isMounted) {
          console.log("🔍 [PdfThumbnails] 6. All thumbnails generated:", thumbs.length);
          setThumbnails(thumbs);
          if (onThumbnailsReady) onThumbnailsReady(thumbs);
        }
      } catch (err) {
        console.error("🚨 [PdfThumbnails] Failed to generate thumbnails:", err);
      }
    };

    generateThumbs();
    
    return () => { isMounted = false; };
  }, [base64Data, onThumbnailsReady]);

  return (
    <div className="thumbnailsList">
      {thumbnails.length === 0 ? (
        <div style={{ padding: "20px", textAlign: "center", color: "#605e5c" }}>
          Loading...
        </div>
      ) : (
        thumbnails.map((t) => (
          <button
            key={t.pageNumber}
            onClick={() => onSelectPage(t.pageNumber)}
            style={{
              display: "block",
              marginBottom: "10px",
              padding: "4px",
              border: t.pageNumber === currentPage ? "2px solid #b82b30" : "1px solid #edebe9",
              borderRadius: "4px",
              background: "#fff",
              cursor: "pointer",
              width: "100%",
            }}
          >
            <img
              src={t.dataUrl}
              alt={`Page ${t.pageNumber}`}
              style={{ width: "100%", height: "auto", display: "block" }}
            />
            <div style={{ textAlign: "center", fontSize: "12px", marginTop: "4px" }}>
              {t.pageNumber}
            </div>
          </button>
        ))
      )}
    </div>
  );
};