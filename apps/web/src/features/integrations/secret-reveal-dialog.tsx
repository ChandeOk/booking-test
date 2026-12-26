import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../../components/ui';
import { CopyButton } from '../businesses/copy-button';

/**
 * One secret value shown once in {@link SecretRevealDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export interface RevealedSecret {
  readonly label: string;
  readonly value: string;
}

/**
 * Props of {@link SecretRevealDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export interface SecretRevealDialogProps {
  readonly title: string;
  readonly description: string;
  readonly secrets: readonly RevealedSecret[];
  readonly onClose: () => void;
}

/**
 * Modal dialog that shows a one-time secret (webhook signing secret or API key) with copy actions.
 *
 * @param props - Dialog title, warning description, secret items and close callback.
 * @returns Dialog with monospace values and «Скопировать» buttons.
 * @remarks The platform returns secrets only once (endpoint create/rotate-secret and API key create); after closing the
 * dialog the value cannot be viewed again. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function SecretRevealDialog({
  title,
  description,
  secrets,
  onClose,
}: SecretRevealDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose();
        }
      }}
    >
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="mt-lg flex flex-col gap-md">
          {secrets.map((revealedSecret) => (
            <div
              key={revealedSecret.label}
              className="flex flex-col gap-xs rounded-control border border-border bg-background p-md"
            >
              <p className="text-xs font-medium text-muted-foreground">{revealedSecret.label}</p>
              <code className="block break-all rounded bg-muted px-sm py-1.5 font-mono text-sm text-foreground">
                {revealedSecret.value}
              </code>
              <div className="flex justify-end">
                <CopyButton
                  value={revealedSecret.value}
                  label="Скопировать"
                  copiedLabel="Скопировано"
                  toastTitle={`${revealedSecret.label}: скопировано`}
                />
              </div>
            </div>
          ))}
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Готово
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
