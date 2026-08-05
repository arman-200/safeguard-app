/**
 * Offline SMS Command System
 *
 * Generates XOR-encrypted, base64-encoded command strings that the child
 * device's SMS receiver can silently process even when offline.
 *
 * Command format (before encryption):
 *   SGC:1:<TYPE>:<UNIX_TS>:<PAYLOAD>:<HEX_CHECKSUM>
 *
 * The shared secret key must be set identically on both Parent and Child apps.
 * Default key is "SafeGuard2024" — change in production.
 */

export type SmsCommandType =
  | 'LOCK'
  | 'UNLOCK'
  | 'SIREN_ON'
  | 'SIREN_OFF'
  | 'BANNER';

export const SMS_COMMAND_DESCRIPTIONS: Record<SmsCommandType, string> = {
  LOCK: 'Remotely locks the child device screen',
  UNLOCK: 'Unlocks the child device screen',
  SIREN_ON: 'Triggers loud alarm on child device (ignores silent mode)',
  SIREN_OFF: 'Stops the alarm on child device',
  BANNER: 'Displays a text banner on child device screen',
};

function xorEncrypt(text: string, key: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    result += String.fromCharCode(
      text.charCodeAt(i) ^ key.charCodeAt(i % key.length)
    );
  }
  // Base64 encode via a simple implementation compatible with React Native
  return Buffer.from(result, 'binary').toString('base64');
}

function checksum(data: string): string {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum = (sum + data.charCodeAt(i)) & 0xff;
  return sum.toString(16).padStart(2, '0').toUpperCase();
}

export function generateSmsCommand(
  type: SmsCommandType,
  payload: string = '',
  sharedKey: string = 'SafeGuard2024'
): string {
  const ts = Math.floor(Date.now() / 1000);
  const body = `SGC:1:${type}:${ts}:${payload}`;
  const chk = checksum(body);
  const raw = `${body}:${chk}`;
  return xorEncrypt(raw, sharedKey);
}

export function decodeSmsCommand(
  encoded: string,
  sharedKey: string = 'SafeGuard2024'
): { type: SmsCommandType; payload: string; ts: number } | null {
  try {
    const binary = Buffer.from(encoded, 'base64').toString('binary');
    let decoded = '';
    for (let i = 0; i < binary.length; i++) {
      decoded += String.fromCharCode(
        binary.charCodeAt(i) ^ sharedKey.charCodeAt(i % sharedKey.length)
      );
    }
    const parts = decoded.split(':');
    if (parts.length < 6 || parts[0] !== 'SGC' || parts[1] !== '1') return null;
    return {
      type: parts[2] as SmsCommandType,
      ts: parseInt(parts[3], 10),
      payload: parts[4],
    };
  } catch {
    return null;
  }
}
