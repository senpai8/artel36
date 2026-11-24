import type { APIRoute } from 'astro';
import { legalDocuments, legalDraft } from '../lib/legal-documents';
export const GET: APIRoute = ({ site }) => {
  // Draft legal texts are noindex and must not be advertised in the sitemap.
  const paths = ['/', ...(!legalDraft ? Object.keys(legalDocuments).map(key => `/${key}/`) : [])];
  const urls = site ? paths.map(path => `<url><loc>${new URL(path, site).href}</loc></url>`).join('') : '';
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
