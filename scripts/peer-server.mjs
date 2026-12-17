import { PeerServer } from 'peer';

const port = Number(process.env.PEER_PORT ?? 9000);
const path = process.env.PEER_PATH ?? '/peerjs';
const key = process.env.PEER_KEY ?? 'peerjs';
const host = process.env.PEER_BIND_HOST;

PeerServer(
  {
    port,
    path,
    key,
    allow_discovery: false,
    ...(host ? { host } : {}),
  },
  (server) => {
    const address = server.address();
    const addressText = typeof address === 'string' ? address : `${address?.address}:${address?.port}`;
    console.log(`PeerServer: ${addressText}, path=${path}`);
  },
);
