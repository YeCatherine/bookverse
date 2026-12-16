'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@forma/ui';
import type { AnnotationEntry } from './useAnnotations';

const excerpt = (text: string) =>
  text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;

const textareaClass =
  'mt-2 block w-full rounded-control border border-forma-border-strong bg-forma-surface p-2 text-forma-text';

/** A note being written: a labelled textarea with Save and Cancel. */
function NoteEditor({
  label,
  initial,
  onSave,
  onCancel,
}: {
  label: string;
  initial: string;
  onSave: (note: string | null) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <div className="mt-2">
      <label className="block text-sm font-semibold text-forma-text">
        {label}
        <textarea
          ref={field}
          value={text}
          maxLength={2000}
          rows={3}
          onChange={(event) => setText(event.target.value)}
          className={textareaClass}
        />
      </label>
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          loading={saving}
          onPress={async () => {
            setSaving(true);
            const done = await onSave(text.trim() || null);
            setSaving(false);
            if (done) onCancel();
          }}
        >
          Save note
        </Button>
        <Button size="sm" variant="ghost" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * The reader's highlights and notes in this chapter, in reading order:
 * jump to one, write or edit its note, delete it, retry one that was not
 * saved, and settle a note another device changed meanwhile.
 */
export function AnnotationsPanel({
  entries,
  message,
  composing,
  onCompose,
  onCancelCompose,
  onJump,
  onRetry,
  onSaveNote,
  onKeepMine,
  onKeepTheirs,
  onDelete,
}: {
  entries: AnnotationEntry[];
  message: string;
  /** A new note on this paragraph (0-based) is being written. */
  composing: number | null;
  onCompose: (note: string | null) => Promise<boolean>;
  onCancelCompose: () => void;
  onJump: (paragraph: number) => void;
  onRetry: (entry: AnnotationEntry) => void;
  onSaveNote: (entry: AnnotationEntry, note: string | null) => Promise<boolean>;
  onKeepMine: (entry: AnnotationEntry) => void;
  onKeepTheirs: (entry: AnnotationEntry) => void;
  onDelete: (entry: AnnotationEntry) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section
      id="annotations"
      aria-labelledby="annotations-heading"
      className="mt-12 border-t border-forma-border pt-6 font-body"
    >
      <h2 id="annotations-heading" className="font-heading text-2xl">
        Highlights and notes
      </h2>
      <p role="status" className="mt-2 min-h-6 text-sm text-forma-muted">
        {message}
      </p>
      {composing !== null && (
        <NoteEditor
          label={`Note on paragraph ${composing + 1}`}
          initial=""
          onSave={onCompose}
          onCancel={onCancelCompose}
        />
      )}
      {entries.length === 0 ? (
        <p className="mt-2 text-forma-muted">
          No highlights in this chapter yet. Select text and choose “Highlight
          selection”.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {entries.map((entry) => {
            const label = `“${excerpt(entry.quote)}”`;
            return (
              <li
                key={entry.clientId}
                className="rounded-card border border-forma-border bg-forma-surface p-4"
              >
                <blockquote className="border-l-4 border-forma-accent pl-3 italic">
                  {excerpt(entry.quote)}
                </blockquote>
                {entry.place.kind === 'orphan' && (
                  <p className="mt-2 text-sm text-forma-muted">
                    This passage is no longer in the chapter.
                  </p>
                )}
                {entry.status === 'failed' && (
                  <p className="mt-2 text-sm text-forma-danger">Not saved.</p>
                )}
                {entry.conflict ? (
                  <div className="mt-2" role="group" aria-label="Note conflict">
                    <p className="text-forma-text">
                      This note was changed on another device. Theirs: “
                      {entry.conflict.theirs.note ?? 'no note'}”. Yours: “
                      {entry.conflict.mine ?? 'no note'}”.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" onPress={() => onKeepMine(entry)}>
                        Keep mine
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={() => onKeepTheirs(entry)}
                      >
                        Keep theirs
                      </Button>
                    </div>
                  </div>
                ) : editing === entry.clientId ? (
                  <NoteEditor
                    label={`Note on ${label}`}
                    initial={entry.note ?? ''}
                    onSave={(note) => onSaveNote(entry, note)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  entry.note && <p className="mt-2">{entry.note}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {entry.place.kind !== 'orphan' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Go to ${label}`}
                      onPress={() =>
                        entry.place.kind !== 'orphan' &&
                        onJump(entry.place.paragraph)
                      }
                    >
                      Go to
                    </Button>
                  )}
                  {entry.status === 'failed' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Retry saving ${label}`}
                      onPress={() => onRetry(entry)}
                    >
                      Retry
                    </Button>
                  ) : (
                    !entry.conflict &&
                    editing !== entry.clientId && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={entry.id === null}
                        aria-label={`${
                          entry.note ? 'Edit note on' : 'Add note to'
                        } ${label}`}
                        onPress={() => setEditing(entry.clientId)}
                      >
                        {entry.note ? 'Edit note' : 'Add note'}
                      </Button>
                    )
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${label}`}
                    disabled={entry.status === 'saving'}
                    onPress={() => onDelete(entry)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
