// Crea las claves de los avisos y las deja en el portapapeles, sin mostrarlas ni guardarlas en disco.
// Pégalas en Supabase → Edge Functions → Secrets con el nombre VAPID_KEYS. Hacerlo otra vez obliga a todos a activar los avisos de nuevo.
import { createECDH } from 'node:crypto'
import { spawnSync } from 'node:child_process'
const ecdh = createECDH('prime256v1')
ecdh.generateKeys()
const line = JSON.stringify({ publicKey: ecdh.getPublicKey('base64url'), privateKey: Buffer.from(ecdh.getPrivateKey('hex').padStart(64, '0'), 'hex').toString('base64url') })
const clip = process.platform === 'win32' ? ['clip'] : process.platform === 'darwin' ? ['pbcopy'] : ['xclip', '-selection', 'clipboard']
const r = spawnSync(clip[0], clip.slice(1), { input: line })
if (r.status !== 0) throw new Error('No se pudo usar el portapapeles.')
console.log('Listo: la clave está copiada. Pégala en Supabase como secreto VAPID_KEYS.')
