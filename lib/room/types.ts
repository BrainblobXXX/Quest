export type RoomCallbacks = {
  onReady?: () => void;
  onConnected?: () => void;
  onMessage?: (raw: string) => void;
  onClose?: () => void;
  onError?: (code: string) => void;
};
