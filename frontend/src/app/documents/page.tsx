'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  Clock,
  XCircle,
  BookOpen,
  Loader2,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { apiErrorMessage, uploadWithProgress } from '@/lib/api';
import { titleCase } from '@/lib/format';
import { Card, CardHeader, Badge, Button, Tabs, Skeleton, cn } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/states';
import KnowledgeSearch from '@/components/KnowledgeSearch';
import { ProgressBar } from '@/components/glass';

type Phase = 'idle' | 'uploading' | 'processing' | 'done' | 'failed';

/**
 * Upload pipeline. Only two states are measured on the client: byte upload
 * progress (XHR) and the server's final answer. The server runs extraction,
 * classification, chunking and embedding in one request, so those steps are
 * shown together as "processing on the server" — never as fake completed
 * sub-steps.
 */
function PipelineStatus({ phase, progress, message }: { phase: Phase; progress: number; message: string }) {
  const steps: { id: Phase | 'result'; label: string; detail: string }[] = [
    { id: 'uploading', label: 'Upload', detail: phase === 'uploading' ? `${Math.round(progress * 100)}% sent` : 'File sent to FinMind' },
    {
      id: 'processing',
      label: 'Processing on the server',
      detail: 'Extraction → classification → chunking → embeddings (one request; the server reports when all finish)',
    },
    { id: 'result', label: 'Result', detail: message || 'Status reported by the server' },
  ];
  const order = { idle: -1, uploading: 0, processing: 1, done: 2, failed: 2 } as const;
  const current = order[phase];
  return (
    <ol className="mt-5 grid gap-3 sm:grid-cols-3" aria-live="polite">
      {steps.map((st, i) => {
        const state = i < current ? 'complete' : i === current ? 'active' : 'waiting';
        const failed = phase === 'failed' && i === 2;
        return (
          <li
            key={st.id}
            className={cn(
              'rounded-xl border p-3.5 transition-colors duration-300',
              failed
                ? 'border-negative-600/25 bg-negative-50/70'
                : state === 'complete' || (phase === 'done' && i === 2)
                  ? 'border-positive-600/20 bg-positive-50/60'
                  : state === 'active'
                    ? 'border-primary-500/35 bg-primary-50/70'
                    : 'border-line bg-surface-soft/40',
            )}
          >
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-900">
              {failed ? (
                <XCircle className="w-4 h-4 text-negative-600" />
              ) : state === 'complete' || (phase === 'done' && i === 2) ? (
                <CheckCircle2 className="w-4 h-4 text-positive-600" />
              ) : state === 'active' ? (
                <Loader2 className="w-4 h-4 text-primary-600 animate-spin" />
              ) : (
                <Clock className="w-4 h-4 text-ink-400" />
              )}
              {st.label}
            </div>
            <p className="mt-1 text-[11.5px] text-ink-500 leading-snug">{st.detail}</p>
            {i === 0 && phase === 'uploading' && <ProgressBar value={progress * 100} className="mt-2" label="Upload progress" />}
            {i === 1 && phase === 'processing' && (
              <div className="mt-2 h-1.5 rounded-full skeleton-shimmer" aria-label="Processing on the server" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

interface Document {
  id: number;
  filename: string;
  status: string;
  document_type: string;
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'processed')
    return (
      <Badge tone="positive">
        <CheckCircle2 className="w-3 h-3" /> Processed
      </Badge>
    );
  if (status === 'error')
    return (
      <Badge tone="negative">
        <XCircle className="w-3 h-3" /> Failed
      </Badge>
    );
  return (
    <Badge tone="caution">
      <Clock className="w-3 h-3" /> {titleCase(status)}
    </Badge>
  );
}

export default function DocumentsPage() {
  const [tab, setTab] = useState('library');
  const documents = useApi<Document[]>('/documents/');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [resultMessage, setResultMessage] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploading = phase === 'uploading' || phase === 'processing';

  const pickFile = (file: File | null) => {
    setSelectedFile(file);
    setPhase('idle');
    setResultMessage('');
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setPhase('uploading');
    setProgress(0);
    setResultMessage('');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const doc = await uploadWithProgress<Document>('/documents/upload', formData, (f) => {
        setProgress(f);
        if (f >= 1) setPhase('processing');
      });
      if (doc.status === 'processed') {
        setPhase('done');
        setResultMessage(`“${doc.filename}” processed as ${titleCase(doc.document_type)}. It is now searchable.`);
      } else {
        setPhase('failed');
        setResultMessage(`The server reported status “${doc.status}”.`);
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      documents.refetch();
    } catch (err) {
      setPhase('failed');
      setResultMessage(apiErrorMessage(err, 'the document upload'));
      documents.refetch();
    }
  };

  const docs = documents.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader accuracy="documents" icon={<FileText className="w-5 h-5" />} eyebrow="Knowledge & AI"
        title="Documents"
        subtitle="Upload financial documents and ask questions grounded in their content."
        actions={
          <Tabs
            tabs={[
              { id: 'library', label: 'Library', icon: <FileText className="w-3.5 h-3.5" /> },
              { id: 'knowledge', label: 'Ask Documents', icon: <BookOpen className="w-3.5 h-3.5" /> },
            ]}
            active={tab}
            onChange={setTab}
          />
        }
      />

      {tab === 'knowledge' ? (
        <Card className="p-6 animate-fade-up">
          <KnowledgeSearch />
        </Card>
      ) : (
        <>
          {/* Upload — glass drop zone, real progress, server-reported result */}
          <Card className="p-6 animate-fade-up">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-[15px] font-semibold text-ink-950">Upload a document</h3>
                <p className="text-[12.5px] text-ink-500 mt-0.5">
                  PDF or .txt, up to 5 MB — the same limits the server enforces.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  pickFile(e.dataTransfer.files?.[0] ?? null);
                }}
                className={cn(
                  'press focus-ring glass-tinted glass-specular flex-1 rounded-2xl border-2 border-dashed px-6 py-7 text-center',
                  dragOver || selectedFile ? '!border-primary-500/60' : '!border-line-strong hover:!border-primary-500/45',
                )}
              >
                <UploadCloud
                  className={cn(
                    'mx-auto w-10 h-10 mb-2 transition-transform duration-300',
                    selectedFile || dragOver ? 'text-primary-600 -translate-y-0.5' : 'text-ink-400',
                  )}
                />
                <span className="text-[13.5px] font-medium text-ink-900">
                  {selectedFile ? selectedFile.name : dragOver ? 'Drop to select' : 'Drop a file here or choose one'}
                </span>
                {selectedFile && (
                  <span className="block text-[12px] text-ink-500 mt-1 tabular">
                    {(selectedFile.size / 1024).toFixed(0)} KB
                  </span>
                )}
              </button>
              <input
                ref={fileInputRef}
                id="document-upload"
                type="file"
                accept=".pdf,.txt"
                className="sr-only"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
              <Button onClick={handleUpload} disabled={!selectedFile} loading={uploading} className="shrink-0">
                Upload &amp; process
              </Button>
            </div>
            {phase !== 'idle' && <PipelineStatus phase={phase} progress={progress} message={resultMessage} />}
          </Card>

          {/* Library */}
          <Card className="animate-fade-up stagger-1">
            <CardHeader
              accuracy="documents"
              title="Your documents"
              subtitle={docs.length > 0 ? `${docs.length} uploaded` : 'Nothing uploaded yet'}
              action={
                <Link href="/knowledge">
                  <Button variant="ghost" size="sm">
                    <BookOpen className="w-3.5 h-3.5" />
                    Ask a question
                  </Button>
                </Link>
              }
            />
            {documents.loading ? (
              <div className="px-6 pb-6 space-y-3">
                {[0, 1].map((i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : documents.error ? (
              <ErrorState
                message={apiErrorMessage(documents.error, 'documents')}
                onRetry={documents.refetch}
              />
            ) : docs.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-6 h-6" />}
                title="No documents yet"
                description="Upload an invoice, statement or contract above. Once processed, you can ask questions about its contents."
              />
            ) : (
              <div className="divide-y divide-ink-950/[0.05]">
                {docs.map((doc, i) => (
                  <div
                    key={doc.id}
                    className={cn('flex items-center justify-between gap-4 px-6 py-4 hover:bg-surface-soft/60 transition-colors', `animate-fade-up stagger-${Math.min(i + 1, 6)}`)}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-surface-soft text-primary-600 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-ink-950 truncate">
                          {doc.filename}
                        </p>
                        <p className="text-[12px] text-ink-500">{titleCase(doc.document_type)}</p>
                      </div>
                    </div>
                    <StatusBadge status={doc.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
