interface NovaWayDocumentPictureInPicture {
  readonly window: Window | null;
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}
interface Window { documentPictureInPicture?: NovaWayDocumentPictureInPicture }
