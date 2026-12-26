import { docsLlms } from '@/lib/source';

export const revalidate = false;

export async function GET() {
  const llmsResponse = await docsLlms.serve('/llms-full.txt');
  if (!llmsResponse) {
    return new Response(null, { status: 404 });
  }
  return llmsResponse;
}
