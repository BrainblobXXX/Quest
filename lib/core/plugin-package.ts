/**
 * Подпись и локальный реестр внешних плагинов.
 *
 * HMAC-SHA256 — прототип целостности и авторства. Для production нужна
 * асимметричная подпись (Ed25519) и доверенный ключ/ключи.
 */
export type PluginPackageManifest = {
  id: string;
  version: string;
  apiVersion: string;
  permissions?: readonly string[];
};

export type PluginPackage = {
  manifest: PluginPackageManifest;
  source: string;
  signature?: string;
};

export type SignedPluginPackage = PluginPackage & { signature: string };

function canonical(pkg: PluginPackage): string {
  return JSON.stringify({
    id: pkg.manifest.id,
    version: pkg.manifest.version,
    apiVersion: pkg.manifest.apiVersion,
    permissions: pkg.manifest.permissions ?? [],
    source: pkg.source,
  });
}

function toBase64(bytes: ArrayBuffer): string {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signPluginPackage(pkg: PluginPackage, secret: string): Promise<SignedPluginPackage> {
  const signature = await crypto.subtle.sign('HMAC', await key(secret), new TextEncoder().encode(canonical(pkg)));
  return { ...pkg, signature: toBase64(signature) };
}

export async function verifyPluginPackage(pkg: PluginPackage, secret: string): Promise<boolean> {
  if (!pkg.signature) return false;
  const signature = Uint8Array.from(atob(pkg.signature), (char) => char.charCodeAt(0));
  return crypto.subtle.verify('HMAC', await key(secret), signature, new TextEncoder().encode(canonical(pkg)));
}

function parse(version: string): number[] {
  return version.split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function compare(a: string, b: string): number {
  const left = parse(a);
  const right = parse(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const delta = (right[index] ?? 0) - (left[index] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export class SignedPluginRegistry {
  private readonly entries = new Map<string, Map<string, SignedPluginPackage>>();

  constructor(private readonly secret: string) {}

  async add(pkg: SignedPluginPackage): Promise<void> {
    if (!(await verifyPluginPackage(pkg, this.secret))) {
      throw new Error(`E_PLUGIN_SIGNATURE:${pkg.manifest.id}@${pkg.manifest.version}`);
    }
    const versions = this.entries.get(pkg.manifest.id) ?? new Map<string, SignedPluginPackage>();
    if (versions.has(pkg.manifest.version)) {
      throw new Error(`E_PLUGIN_DUPLICATE:${pkg.manifest.id}@${pkg.manifest.version}`);
    }
    versions.set(pkg.manifest.version, pkg);
    this.entries.set(pkg.manifest.id, versions);
  }

  get(id: string, version?: string): SignedPluginPackage | undefined {
    const versions = this.entries.get(id);
    if (!versions) return undefined;
    if (version) return versions.get(version);
    const latest = [...versions.keys()].sort(compare)[0];
    return latest ? versions.get(latest) : undefined;
  }

  list(): readonly SignedPluginPackage[] {
    return [...this.entries.values()].flatMap((versions) => [...versions.values()]);
  }
}
