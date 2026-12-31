import * as React from 'react';

interface ISimplePdfPreviewProps {
  fileUrl: string;
  pageNumber: number;
  onLoaded?: (totalPages: number) => void;
}

export const SimplePdfPreview: React.FC<ISimplePdfPreviewProps> = ({ fileUrl, onLoaded }) => {
  // Fake the page count so the UI doesn't break
  React.useEffect(() => {
    if (onLoaded) {
      onLoaded(1);
    }
  }, [onLoaded]);

  return (
    <div style={{ width: '100%', height: '100%', background: '#f3f2f1' }}>
      <iframe
        src={fileUrl}
        width="100%"
        height="100%"
        style={{ border: 'none', minHeight: '600px' }}
        title="PDF Preview"
      />
    </div>
  );
};