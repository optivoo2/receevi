"use client";

import { NextIntlClientProvider } from 'next-intl';
import ptBR from '@/messages/pt-BR.json';
import React from 'react';

export default function I18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextIntlClientProvider locale="pt-BR" messages={ptBR as any}>
      {children}
    </NextIntlClientProvider>
  );
}
