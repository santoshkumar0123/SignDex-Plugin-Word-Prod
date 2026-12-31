import * as React from 'react';
import * as pdfjsLib from 'pdfjs-dist';

// // @ts-ignore - JS file import, resolved by webpack to a URL string
// import pdfWorkerUrl from '../assets/pdf.worker.min.js';
// pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// 👇 Point to your local asset instead of the CDN
pdfjsLib.GlobalWorkerOptions.workerSrc = "/assets/pdf.worker.min.js";

export interface IPageThumbnail {
  pageNumber: number;
  dataUrl: string;
}

export interface IPdfPreviewProps {
  fileRef: string;
  siteUrl: string;
  fileName?: string;
  pageNumber?: number;
  /**
   * 'single'     → render one page at a time on a canvas (default, legacy)
   * 'continuous' → render all pages stacked in a scrollable column
   */
  mode?: 'single' | 'continuous';
  /** Grow to the natural height of the pages (no inner scrollbar) so the parent scrolls. Continuous mode only. */
  autoHeight?: boolean;

  /**
   * 🆕 Zoom multiplier applied on top of "fit-width" (1 = fit width).
   *    Continuous mode only. Passing this prop (even `1`) switches the viewer
   *    into "zoomable" mode: horizontal scroll, re-render on zoom / rotation /
   *    container resize (e.g. full screen). When it is omitted (the left panel)
   *    the viewer behaves exactly as before.
   */
  zoom?: number;

  /**
   * 🆕 Extra clockwise rotation of the VIEW in degrees (0 / 90 / 180 / 270).
   *    Zoomable mode only. While rotated, page overlays (field markers) are not
   *    rendered, because stored field coordinates belong to the un-rotated page.
   */
  rotation?: number;

  onLoaded?: (totalPages: number) => void;
  onThumbnailsReady?: (thumbnails: IPageThumbnail[]) => void;
  /** Fires as the user scrolls; identifies the top-most visible page. */
  onPageVisibilityChange?: (pageNumber: number) => void;

  /**
   * 🆕 Renders an overlay on top of each page in continuous mode.
   *    The parent uses this to place field markers, capture click/drop
   *    events, and visually decorate each page.
   *
   *    The overlay is rendered as a sibling of the canvas inside a
   *    relatively-positioned wrapper, so it automatically aligns with
   *    the page — no imperative DOM measuring needed.
   */
  renderPageOverlay?: (pageNumber: number) => React.ReactNode;

  /**
   * How to size the PDF inside its container:
   *   'fit-width'  → fit width, allow vertical scroll (default)
   *   'fit-both'   → fit both width and height, no scrolling (single mode only)
   */
  fit?: 'fit-width' | 'fit-both';
}

interface IPdfPreviewState {
  status: 'loading' | 'rendering' | 'ready' | 'error';
  errorMessage: string;
}

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
/** Safety cap so high zoom levels don't create gigantic canvases. */
const MAX_CANVAS_WIDTH_PX = 4096;

export default class PdfPreview
  extends React.Component<IPdfPreviewProps, IPdfPreviewState> {

  private _canvasRef = React.createRef<HTMLCanvasElement>();
  private _continuousContainerRef = React.createRef<HTMLDivElement>();
  private _pageRefs: Array<HTMLDivElement | null> = [];
  private _pdfDoc: pdfjsLib.PDFDocumentProxy | undefined;
  private _renderedPages = new Set<number>();
  private _scrollListenerAttached = false;
  private _renderGeneration = 0;
  private _lastReportedPage = 0;

  // 🆕 zoomable-mode helpers (unused by the left panel)
  private _renderTasks: { [page: number]: { cancel: () => void } | undefined } = {};
  private _renderLoop: Promise<void> = Promise.resolve();
  private _resizeObserver: any;
  private _resizeTimer: number | undefined;
  private _lastWidth = 0;

  constructor(props: IPdfPreviewProps) {
    super(props);
    this.state = {
      status: 'loading',
      errorMessage: ''
    };
  }

  public async componentDidMount(): Promise<void> {
    this._setupResizeObserver();
    await this._loadAndRender();
  }

  public async componentDidUpdate(prevProps: IPdfPreviewProps): Promise<void> {
    // Reload if the source file changed
    if (
      prevProps.fileRef !== this.props.fileRef ||
      prevProps.siteUrl !== this.props.siteUrl ||
      prevProps.mode !== this.props.mode
    ) {
      this._renderGeneration++;
      this._cancelRenderTasks();
      this._renderedPages.clear();
      this._pageRefs = [];
      this._lastReportedPage = 0; // 👈 reset on reload
      this._detachScrollListener();
      if (this._pdfDoc) {
        this._pdfDoc.destroy().catch(() => { /* ignore */ });
        this._pdfDoc = undefined;
      }
      await this._loadAndRender();
      return;
    }

    // 🆕 Zoomable mode: zoom changed → re-render pages at the new width (debounced)
    if (
      this._isZoomable() &&
      this.props.mode === 'continuous' &&
      this._pdfDoc &&
      prevProps.zoom !== this.props.zoom
    ) {
      this._scheduleRerender();
    }

    // 🆕 Zoomable mode: rotation changed → re-render immediately
    if (
      this._isZoomable() &&
      this.props.mode === 'continuous' &&
      this._pdfDoc &&
      this.state.status === 'ready' &&
      prevProps.rotation !== this.props.rotation
    ) {
      this._rerenderAll();
    }

    // Single-mode: re-render when the parent changes the requested page
    if (
      this.props.mode !== 'continuous' &&
      this._pdfDoc &&
      prevProps.pageNumber !== this.props.pageNumber &&
      this.props.pageNumber &&
      this.props.pageNumber > 0
    ) {
      this._renderSpecificPage(this.props.pageNumber).catch(err => {
        console.error('[SignDex PdfPreview] Page re-render failed:', err);
      });
    }

    // Continuous-mode: scroll to the requested page when it changes,
    // but ignore page numbers that came from our own scrolling
    if (
      this.props.mode === 'continuous' &&
      this._pdfDoc &&
      prevProps.pageNumber !== this.props.pageNumber &&
      this.props.pageNumber &&
      this.props.pageNumber > 0 &&
      this.props.pageNumber !== this._lastReportedPage
    ) {
      this._scrollToPage(this.props.pageNumber);
    }
  }

  public componentWillUnmount(): void {
    try { this._singleRenderTask?.cancel(); } catch { /* ignore */ }
    this._renderGeneration++;
    this._cancelRenderTasks();
    if (this._resizeTimer) window.clearTimeout(this._resizeTimer);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = undefined;
    }
    if (this._pdfDoc) {
      this._pdfDoc.destroy().catch(() => { /* ignore */ });
      this._pdfDoc = undefined;
    }
    this._detachScrollListener();
  }

  public render(): JSX.Element {
    const isImage = this._isImageFile();
    const isContinuous = this.props.mode === 'continuous';
    const zoomable = this._isZoomable();

    return (
      <div
        style={
          this.props.autoHeight
            ? { position: 'relative', width: '100%' }
            : {
                position: 'relative',
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
              }
        }
      >

        {isImage && this.state.status === 'ready' && (
          <img
            src={this._buildDownloadUrl()}
            alt="Document preview"
            style={{
              display: 'block',
              width: '100%',
              height: 'auto',
              border: '1px solid #edebe9',
              borderRadius: '6px',
              background: '#ffffff',
              margin: '0 auto'
            }}
            onError={() => {
              this.setState({
                status: 'error',
                errorMessage: 'Failed to load image'
              });
            }}
          />
        )}

        {/* SINGLE-PAGE canvas (legacy) */}
        {!isImage && !isContinuous && (
          <canvas
            ref={this._canvasRef}
            style={{
              display: this.state.status === 'ready' ? 'block' : 'none',
              border: '1px solid #edebe9',
              borderRadius: '6px',
              background: '#ffffff',
              margin: '0 auto',
              maxWidth: '100%'
            }}
          />
        )}

        {/* CONTINUOUS scroll container */}
        {!isImage && isContinuous && (
          <div
            ref={this._continuousContainerRef}
            style={
              this.props.autoHeight
                ? {
                    position: 'relative',
                    width: '100%',
                    background: '#f3f2f1',
                    padding: '12px 0',
                  }
                : zoomable
                  ? {
                      // 🆕 zoomable (Place Fields): always reserve the scrollbar → stable
                      // width, and scroll sideways when zoomed in
                      position: 'relative',
                      width: '100%',
                      flex: 1,
                      minHeight: 0,
                      overflowY: 'scroll',
                      overflowX: 'auto',
                      background: '#f3f2f1',
                      padding: '12px 0',
                    }
                  : {
                      position: 'relative',
                      width: '100%',
                      flex: 1,
                      minHeight: 0,
                      overflowY: 'auto',
                      overflowX: 'hidden',
                      background: '#f3f2f1',
                      padding: '12px 0',
                    }
            }
          >
            {this.state.status === 'ready' && this._renderContinuousPages()}
          </div>
        )}

        {this.state.status === 'loading' && (
          <div style={this._centeredBox()}>
            <div style={{ fontSize: 12, color: '#605e5c' }}>
              Loading preview…
            </div>
          </div>
        )}

        {this.state.status === 'error' && (
          <div style={this._centeredBox()}>
            <div style={{
              fontSize: 12,
              color: '#a80000',
              textAlign: 'center',
              padding: 12
            }}>
              {this.state.errorMessage || 'Preview unavailable'}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // CONTINUOUS MODE — one canvas per page, stacked vertically.
  // Each page wrapper is `position: relative`, so the overlay
  // (sibling of the canvas) is naturally aligned to the page.
  // ─────────────────────────────────────────────────────────────
  private _renderContinuousPages(): JSX.Element {
    // 🆕 Place Fields uses the zoomable layout; everything else (left panel) is unchanged
    if (this._isZoomable()) return this._renderZoomablePages();

    const total = this._pdfDoc ? this._pdfDoc.numPages : 0;
    const pages: JSX.Element[] = [];

    for (let i = 1; i <= total; i++) {
      pages.push(
        <div
          key={i}
          ref={(el) => { this._pageRefs[i] = el; }}
          data-page-number={i}
          style={{
            position: 'relative',               // ← anchor for the overlay
            width: '100%',
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'center'
          }}
        >
          <canvas
            data-page-number={i}
            style={{
              border: '1px solid #edebe9',
              borderRadius: 4,
              background: '#ffffff',
              maxWidth: '100%',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)'
            }}
          />
          {this.props.renderPageOverlay && (
            <div
              data-page-overlay={i}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                pointerEvents: 'auto'
              }}
            >
              {this.props.renderPageOverlay(i)}
            </div>
          )}
        </div>
      );
    }
    return <>{pages}</>;
  }

  private async _renderAllContinuousPages(): Promise<void> {
    if (!this._pdfDoc) return;
    const generation = this._renderGeneration;
    const total = this._pdfDoc.numPages;

    await new Promise((resolve) => setTimeout(resolve, 50));

    for (let i = 1; i <= total; i++) {
      if (generation !== this._renderGeneration) return;
      if (this._renderedPages.has(i)) continue;
      try {
        await this._renderContinuousPage(i);
        this._renderedPages.add(i);
      } catch (err) {
        console.warn(`[SignDex PdfPreview] Page ${i} failed:`, err);
      }
    }

    this._attachScrollListener();
  }

  private async _renderContinuousPage(pageNumber: number): Promise<void> {
    if (!this._pdfDoc) return;
    const wrapper = this._pageRefs[pageNumber];
    if (!wrapper) return;

    const canvas = wrapper.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const page = await this._pdfDoc.getPage(pageNumber);
    const context = canvas.getContext('2d');
    if (!context) return;

    const container = this._continuousContainerRef.current;
    const availableWidth = wrapper.clientWidth > 0
      ? wrapper.clientWidth - 8
      : (container ? container.clientWidth - 24 : 600);
    const displayWidth = Math.max(200, availableWidth);

    const baseViewport = page.getViewport({ scale: 1 });
    const dpr = window.devicePixelRatio || 1;
    const renderScale = Math.max(2, dpr);

    const cssScale = displayWidth / baseViewport.width;
    const renderViewport = page.getViewport({ scale: cssScale * renderScale });

    canvas.width = renderViewport.width;
    canvas.height = renderViewport.height;
    canvas.style.width = `${baseViewport.width * cssScale}px`;
    canvas.style.height = `${baseViewport.height * cssScale}px`;
    canvas.style.maxWidth = '100%';

    await page.render({
      canvasContext: context,
      viewport: renderViewport
    }).promise;
  }

  // ═════════════════════════════════════════════════════════════
  // 🆕 ZOOMABLE MODE (Place Fields) — zoom, rotate, resize-aware.
  // Only used when the `zoom` prop is supplied. The left panel never
  // supplies it, so none of this code runs there.
  // ═════════════════════════════════════════════════════════════

  private _isZoomable(): boolean {
    return this.props.zoom !== undefined;
  }

  /**
   * Each page is: wrapper (full width) → box (shrink-wraps the canvas, centred)
   * → canvas + overlay. The overlay therefore always matches the canvas
   * exactly, at any zoom.
   */
  private _renderZoomablePages(): JSX.Element {
    const total = this._pdfDoc ? this._pdfDoc.numPages : 0;
    const rotated = ((this.props.rotation || 0) % 360) !== 0;
    const pages: JSX.Element[] = [];

    for (let i = 1; i <= total; i++) {
      pages.push(
        <div
          key={i}
          ref={(el) => { this._pageRefs[i] = el; }}
          data-page-number={i}
          style={{
            position: 'relative',
            width: '100%',
            marginBottom: 16
          }}
        >
          <div
            style={{
              position: 'relative',
              width: 'fit-content',
              margin: '0 auto'
            }}
          >
            <canvas
              data-page-number={i}
              style={{
                display: 'block',
                border: '1px solid #edebe9',
                borderRadius: 4,
                background: '#ffffff',
                boxShadow: '0 1px 4px rgba(0,0,0,0.06)'
              }}
            />
            {this.props.renderPageOverlay && !rotated && (
              <div
                data-page-overlay={i}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  pointerEvents: 'auto'
                }}
              >
                {this.props.renderPageOverlay(i)}
              </div>
            )}
          </div>
        </div>
      );
    }
    return <>{pages}</>;
  }

  /** Cancels in-flight renders, then (re)renders every page. */
  private _rerenderAll(): void {
    this._renderGeneration++;
    const generation = this._renderGeneration;
    this._cancelRenderTasks();
    this._renderedPages.clear();

    const previous = this._renderLoop;
    this._renderLoop = previous
      .catch(() => undefined)
      .then(() => this._renderAllZoomablePages(generation))
      .catch(err => console.warn('[SignDex PdfPreview] Continuous render failed:', err));
  }

  private _scheduleRerender(): void {
    if (this._resizeTimer) window.clearTimeout(this._resizeTimer);
    this._resizeTimer = window.setTimeout(() => {
      this._resizeTimer = undefined;
      if (
        this._pdfDoc &&
        this.props.mode === 'continuous' &&
        this.state.status === 'ready'
      ) {
        this._rerenderAll();
      }
    }, 200);
  }

  private _cancelRenderTasks(): void {
    Object.keys(this._renderTasks).forEach((key) => {
      const task = this._renderTasks[Number(key)];
      if (task) {
        try { task.cancel(); } catch { /* ignore */ }
      }
    });
    this._renderTasks = {};
  }

  private _setupResizeObserver(): void {
    if (!this._isZoomable()) return;
    const container = this._continuousContainerRef.current;
    const RO = (window as any).ResizeObserver;
    if (!container || !RO) return;

    this._lastWidth = container.clientWidth;
    this._resizeObserver = new RO(() => {
      const c = this._continuousContainerRef.current;
      if (!c) return;
      if (Math.abs(c.clientWidth - this._lastWidth) < 2) return;
      this._lastWidth = c.clientWidth;
      this._scheduleRerender(); // e.g. entering / leaving full screen
    });
    this._resizeObserver.observe(container);
  }

  private async _renderAllZoomablePages(generation: number): Promise<void> {
    if (!this._pdfDoc) return;
    const total = this._pdfDoc.numPages;

    await new Promise((resolve) => setTimeout(resolve, 50));

    for (let i = 1; i <= total; i++) {
      if (generation !== this._renderGeneration) return;
      if (this._renderedPages.has(i)) continue;
      try {
        await this._renderZoomablePage(i, generation);
        if (generation === this._renderGeneration) {
          this._renderedPages.add(i);
        }
      } catch (err) {
        console.warn(`[SignDex PdfPreview] Page ${i} failed:`, err);
      }
    }

    if (generation === this._renderGeneration) {
      this._attachScrollListener();
    }
  }

  private async _renderZoomablePage(pageNumber: number, generation: number): Promise<void> {
    if (!this._pdfDoc) return;
    const wrapper = this._pageRefs[pageNumber];
    if (!wrapper) return;

    const canvas = wrapper.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const page = await this._pdfDoc.getPage(pageNumber);
    if (generation !== this._renderGeneration) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    // Width available for "fit-width" (zoom = 1)
    const container = this._continuousContainerRef.current;
    const fitWidth = container && container.clientWidth > 0
      ? container.clientWidth - 16
      : (wrapper.clientWidth > 0 ? wrapper.clientWidth - 16 : 600);
    const zoom = this.props.zoom && this.props.zoom > 0 ? this.props.zoom : 1;
    const displayWidth = Math.max(200, fitWidth) * zoom;

    // User rotation is added on top of the page's own /Rotate value
    const rotation = (((page as any).rotate || 0) + (this.props.rotation || 0)) % 360;
    const baseViewport = page.getViewport({ scale: 1, rotation });
    const dpr = window.devicePixelRatio || 1;

    const cssScale = displayWidth / baseViewport.width;
    // Sharpness multiplier, capped so the canvas never gets enormous
    const pixelRatio = Math.max(
      1,
      Math.min(Math.max(2, dpr), MAX_CANVAS_WIDTH_PX / displayWidth)
    );
    const renderViewport = page.getViewport({ scale: cssScale * pixelRatio, rotation });

    canvas.width = renderViewport.width;
    canvas.height = renderViewport.height;
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${baseViewport.height * cssScale}px`;
    canvas.style.maxWidth = 'none';

    const task = page.render({
      canvasContext: context,
      viewport: renderViewport
    });
    this._renderTasks[pageNumber] = task;

    try {
      await task.promise;
    } catch (err) {
      if (err && (err as any).name === 'RenderingCancelledException') return;
      throw err;
    } finally {
      if (this._renderTasks[pageNumber] === task) {
        delete this._renderTasks[pageNumber];
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // SCROLL TRACKING
  // ─────────────────────────────────────────────────────────────
  private _attachScrollListener(): void {
    if (this._scrollListenerAttached) return;
    const container = this._continuousContainerRef.current;
    if (!container) return;

    container.addEventListener('scroll', this._onScroll);
    this._scrollListenerAttached = true;
  }

  private _detachScrollListener(): void {
    const container = this._continuousContainerRef.current;
    if (container && this._scrollListenerAttached) {
      container.removeEventListener('scroll', this._onScroll);
    }
    this._scrollListenerAttached = false;
  }

  private _onScroll = (): void => {
    if (!this.props.onPageVisibilityChange) return;
    const container = this._continuousContainerRef.current;
    if (!container) return;

    const total = this._pdfDoc ? this._pdfDoc.numPages : 0;
    if (total === 0) return;

    const containerRect = container.getBoundingClientRect();
    const referenceY = containerRect.top + 20;

    let visible = 1;
    for (let i = 1; i <= total; i++) {
      const el = this._pageRefs[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > referenceY) {
        visible = i;
        break;
      }
    }

    this._lastReportedPage = visible;
    this.props.onPageVisibilityChange(visible);
  };

  private _scrollToPage(pageNumber: number): void {
    const el = this._pageRefs[pageNumber];
    const container = this._continuousContainerRef.current;
    if (!el || !container) return;
    container.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
  }

  // ─────────────────────────────────────────────────────────────
  // SHARED HELPERS
  // ─────────────────────────────────────────────────────────────
  private _centeredBox(): React.CSSProperties {
    return {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 200,
      background: '#faf9f8',
      border: '1px solid #edebe9',
      borderRadius: 6
    };
  }

  private _getExtension(): string {
    const name = this.props.fileName || this.props.fileRef || '';
    const lastDot = name.lastIndexOf('.');
    if (lastDot === -1) return '';
    return name.substring(lastDot + 1).toLowerCase();
  }

  private _isImageFile(): boolean {
    return IMAGE_EXTENSIONS.indexOf(this._getExtension()) !== -1;
  }

  private _buildDownloadUrl(): string {
    if (this.props.fileRef.startsWith("data:") || this.props.fileRef.startsWith("blob:")) {
      return this.props.fileRef;
    }
    const origin = window.location.origin;
    return `${origin}${this.props.fileRef}`;
  }

  private async _loadAndRender(): Promise<void> {
    if (this._isImageFile()) {
      this.setState({ status: 'ready' });
      if (this.props.onLoaded) this.props.onLoaded(1);
      return;
    }

    try {
      const downloadUrl = this._buildDownloadUrl();
      const loadingTask = pdfjsLib.getDocument({
        url: downloadUrl,
        withCredentials: true
      });
      this._pdfDoc = await loadingTask.promise;

      if (this.props.onLoaded) {
        this.props.onLoaded(this._pdfDoc.numPages);
      }

      if (this.props.mode === 'continuous') {
        this.setState({ status: 'ready' }, () => {
          if (this._isZoomable()) {
            // 🆕 Place Fields (zoom / rotate aware)
            this._rerenderAll();
          } else {
            // Left panel: unchanged
            this._renderAllContinuousPages().catch(err =>
              console.warn('[SignDex PdfPreview] Continuous render failed:', err)
            );
          }
        });
      } else {
        const pageNumber = this.props.pageNumber || 1;
        await this._renderSpecificPage(pageNumber);
      }

      if (this.props.onThumbnailsReady) {
        this._generateThumbnails().catch(err => {
          console.warn('[SignDex PdfPreview] Thumbnail generation failed:', err);
        });
      }
    } catch (err) {
      console.error('[SignDex PdfPreview] Failed to render PDF:', err);
      this.setState({
        status: 'error',
        errorMessage:
          err instanceof Error ? err.message : 'Preview unavailable'
      });
    }
  }

  private _singleRenderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
  private _singleRenderSeq = 0;

  private async _renderSpecificPage(pageNumber: number): Promise<void> {
    if (!this._pdfDoc) return;
    const seq = ++this._singleRenderSeq;

    // Stop any render still running on this canvas and wait for it to end
    const previous = this._singleRenderTask;
    if (previous) {
      try { previous.cancel(); } catch { /* ignore */ }
      try { await previous.promise; } catch { /* cancelled */ }
      this._singleRenderTask = null;
    }
    if (seq !== this._singleRenderSeq || !this._pdfDoc) return; // a newer call took over

    const total = this._pdfDoc.numPages;
    const safePage = Math.max(1, Math.min(pageNumber, total));

    this.setState({ status: 'rendering' });

    const page = await this._pdfDoc.getPage(safePage);
    if (seq !== this._singleRenderSeq) return;

    const canvas = this._canvasRef.current;
    if (!canvas) {
      this.setState({ status: 'error', errorMessage: 'Canvas unavailable' });
      return;
    }
    const context = canvas.getContext('2d');
    if (!context) {
      this.setState({ status: 'error', errorMessage: 'Canvas context unavailable' });
      return;
    }

    // ── your existing size calculation, unchanged ──
    const parentEl = canvas.parentElement;
    const computedStyle = parentEl ? window.getComputedStyle(parentEl) : null;
    const padLeft = computedStyle ? parseFloat(computedStyle.paddingLeft) : 0;
    const padRight = computedStyle ? parseFloat(computedStyle.paddingRight) : 0;
    const scrollArea = parentEl?.parentElement;
    const measureTarget = scrollArea || parentEl;
    const availableWidth = measureTarget && measureTarget.clientWidth > 0
      ? measureTarget.clientWidth - padLeft - padRight - 20
      : 600;
    const displayWidth = Math.max(200, availableWidth);

    const dpr = window.devicePixelRatio || 1;
    const renderScale = Math.max(2, dpr);

    const baseViewport = page.getViewport({ scale: 1 });
    const widthScale = displayWidth / baseViewport.width;
    let cssScale = widthScale;

    if (this.props.fit === 'fit-both') {
      const availHeight = scrollArea ? scrollArea.clientHeight - 40 : 0;
      const heightScale = availHeight > 0 ? availHeight / baseViewport.height : widthScale;
      cssScale = Math.min(widthScale, heightScale);
    }

    const cssWidth = baseViewport.width * cssScale;
    const cssHeight = baseViewport.height * cssScale;
    const renderViewport = page.getViewport({ scale: cssScale * renderScale });

    canvas.width = renderViewport.width;
    canvas.height = renderViewport.height;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    canvas.style.maxWidth = '100%';
    // ── end of unchanged block ──

    const task = page.render({ canvasContext: context, viewport: renderViewport });
    this._singleRenderTask = task;
    try {
      await task.promise;
    } catch (err) {
      if ((err as { name?: string })?.name === 'RenderingCancelledException') return;
      throw err;
    }
    if (seq !== this._singleRenderSeq) return;
    this._singleRenderTask = null;

    canvas.style.display = 'block';
    this.setState({ status: 'ready' });
  }

  private async _generateThumbnails(): Promise<void> {
    if (!this._pdfDoc || !this.props.onThumbnailsReady) return;
    const total = this._pdfDoc.numPages;
    const thumbs: IPageThumbnail[] = [];

    for (let i = 1; i <= total; i++) {
      try {
        const page = await this._pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 0.35 });
        const offscreen = document.createElement('canvas');
        offscreen.width = viewport.width;
        offscreen.height = viewport.height;
        const ctx = offscreen.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvasContext: ctx, viewport }).promise;
        thumbs.push({ pageNumber: i, dataUrl: offscreen.toDataURL('image/png') });
      } catch (err) {
        console.warn(`[SignDex PdfPreview] Thumb ${i} failed:`, err);
      }
    }
    this.props.onThumbnailsReady(thumbs);
  }
}