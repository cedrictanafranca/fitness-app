import type { PropsWithChildren } from 'react';
import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';

export default function Html({children}:PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return <html {...htmlAttributes} lang="en"><head><meta charSet="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
    <title>Fuel</title><meta name="theme-color" content="#14231e"/>
    <link rel="manifest" href="/manifest.webmanifest"/><link rel="apple-touch-icon" href="/fuel-192.png"/>
    <ScrollViewStyleReset/>{headNodes}</head><body {...bodyAttributes}>{children}{bodyNodes}</body></html>;
}
