"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailFieldError } from "@/lib/email";
import { copy, type Locale } from "@/lib/i18n";

export function LoginDialog({ locale = "pl", open, onClose }: { locale?: Locale; open: boolean; onClose: () => void }) {
  const text = copy(locale);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md" closeLabel={text.close}>
        <DialogHeader>
          <DialogTitle className="text-xl">{text.signInTitle}</DialogTitle>
          <DialogDescription className="text-sm text-[var(--quiet)]">{text.signInHint}</DialogDescription>
        </DialogHeader>
        {open ? <LoginForm locale={locale} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LoginForm({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const text = copy(locale);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const invalid = emailFieldError(email, locale);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError("");
    setSending(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      const body = (await response.json()) as { ok?: boolean; message?: string };
      if (response.ok && body.ok) setDone(body.message ?? text.checkMailLogin);
      else setError(body.message ?? text.sendFailed);
    } catch {
      setError(text.sendFailed);
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-base">{done}</p>
        <Button type="button" className="h-11 text-base" onClick={onClose}>{text.close}</Button>
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={onSubmit}>
      <div className="flex flex-col gap-1">
        <Label htmlFor="login-email" className="text-sm">{text.emailLabel}</Label>
        <Input
          id="login-email"
          className="field"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={email}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "login-email-error" : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        {error ? <p id="login-email-error" role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
      </div>
      <Button type="submit" className="h-11 text-base" disabled={sending}>
        {sending ? text.sending : text.sendLoginLink}
      </Button>
    </form>
  );
}
