import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, toast } from '../../components/ui';

async function writeTextToClipboard(clipboardText: string): Promise<boolean> {
  if (navigator.clipboard !== undefined) {
    try {
      await navigator.clipboard.writeText(clipboardText);
      return true;
    } catch {
      // Clipboard API can be unavailable or denied (for example in an insecure context); try the fallback below.
    }
  }
  try {
    const textArea = document.createElement('textarea');
    textArea.value = clipboardText;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.select();
    const isExecuted = document.execCommand('copy');
    textArea.remove();
    return isExecuted;
  } catch {
    return false;
  }
}

/**
 * Props of {@link CopyButton}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export interface CopyButtonProps {
  readonly value: string;
  readonly label?: string;
  readonly copiedLabel?: string;
  readonly toastTitle?: string;
}

/**
 * Button that copies a value (usually the public booking link) to the clipboard and shows a toast.
 *
 * @param props - Value to copy, button labels and optional toast title.
 * @returns Secondary small button with a copy/check icon.
 * @remarks Shows «Скопировано» for two seconds after a successful copy. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function CopyButton({
  value,
  label = 'Скопировать',
  copiedLabel = 'Скопировано',
  toastTitle = 'Ссылка скопирована',
}: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) {
      return;
    }
    const timeoutId = window.setTimeout(() => setIsCopied(false), 2000);
    return () => window.clearTimeout(timeoutId);
  }, [isCopied]);

  async function handleCopy(): Promise<void> {
    const isCopiedToClipboard = await writeTextToClipboard(value);
    if (!isCopiedToClipboard) {
      toast('Не удалось скопировать', { description: 'Скопируйте ссылку вручную.' });
      return;
    }
    setIsCopied(true);
    toast(toastTitle, { description: value });
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => {
        void handleCopy();
      }}
    >
      {isCopied ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <Copy aria-hidden="true" className="size-4" />
      )}
      {isCopied ? copiedLabel : label}
    </Button>
  );
}
