type Request =
  | { action: 'status' | 'read' | 'remove' }
  | { action: 'save'; email: string; password: string };

export interface SavedSignInReply {
  available?: boolean;
  email?: string;
  password?: string;
  saved?: boolean;
}

export function iosSavedSignIn(request: Request): Promise<SavedSignInReply> | undefined {
  const native = (window as Window & { webkit?: { messageHandlers?: {
    novaWaySignIn?: { postMessage: (request: Request) => Promise<SavedSignInReply> };
  } } }).webkit?.messageHandlers?.novaWaySignIn;
  return native?.postMessage(request);
}
