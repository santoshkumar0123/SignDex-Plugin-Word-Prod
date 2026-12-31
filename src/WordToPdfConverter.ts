// src/WordToPdfConverter.ts
import html2pdf from "html2pdf.js";
import { renderAsync } from "docx-preview";

export class WordToPdfConverter {
  public static async convert(base64Data: string): Promise<string> {
    try {
      const base64Content = base64Data.split(",")[1] || base64Data;
      const byteCharacters = atob(base64Content);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const docxBlob = new Blob([new Uint8Array(byteNumbers)], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      });

      // Create a hidden container
      const container = document.createElement("div");
      container.style.width = "800px";
      container.style.background = "#ffffff";
      container.style.position = "absolute";
      container.style.left = "-9999px"; 
      document.body.appendChild(container);

      // Render docx to HTML
      await renderAsync(docxBlob, container, undefined, {
        className: "docx",
        inWrapper: true,
      });

      // Convert to PDF
      const pdfBlob = await html2pdf()
        .set({
          margin: 10,
          filename: "document.pdf",
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { 
            scale: 2, 
            useCORS: true, 
            logging: false 
          },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
        })
        .from(container)
        .outputPdf("blob");

      document.body.removeChild(container);

      return URL.createObjectURL(pdfBlob);
    } catch (error) {
      console.error("[WordToPdfConverter] Conversion failed:", error);
      throw new Error("Could not convert Word document to PDF.");
    }
  }
}