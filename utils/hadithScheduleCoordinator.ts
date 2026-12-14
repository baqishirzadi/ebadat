type HadithScheduleCallback = (reason: string) => Promise<void>;

let hadithScheduleCallback: HadithScheduleCallback | null = null;

export function registerHadithScheduleCallback(callback: HadithScheduleCallback): void {
  hadithScheduleCallback = callback;
}

export function unregisterHadithScheduleCallback(): void {
  hadithScheduleCallback = null;
}

export async function triggerHadithScheduleFromBackground(reason: string): Promise<boolean> {
  if (!hadithScheduleCallback) return false;
  await hadithScheduleCallback(reason);
  return true;
}

export async function waitForHadithScheduleCallback(timeoutMs = 8000): Promise<boolean> {
  const started = Date.now();
  while (!hadithScheduleCallback && Date.now() - started < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return Boolean(hadithScheduleCallback);
}
