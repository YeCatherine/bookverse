'use client';
import React, { FC, useEffect, useState } from 'react';
import { api, apiResponseMessage } from '@/lib/api';
import Link from 'next/link';
import { Button, Card } from '@forma/ui';
import { RequestError } from '@/components/ui/RequestError';
import { BookCover } from '@/components/BookCover';

/**
 * Capitalizes the first letter of the given string.
 *
 * @param {string} string - The string to capitalize.
 *
 * @returns {string} The capitalized string.
 */
function capitalizeFirstLetter(string: string): string {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

interface ContentItem {
  id: string;

  [key: string]: any;
}

interface ContentItemPageProps {
  entity?: string;
  titleFields?: string[];
}

/**
 * Renders the page for a specific type of content item.
 *
 * @param {ContentItemPageProps} props - The properties of the component.
 *
 * @returns {React.ReactElement} The React component.
 */
const ContentItemPage: FC<ContentItemPageProps> = ({
  entity = 'author',
  titleFields = ['title'],
}) => {
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  // Bumped by "Try again" to run the fetch effect once more.
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  // Failed loads in a row, so a retry that fails again can say so.
  const [failures, setFailures] = useState(0);
  const itemsPerPage = 10;

  useEffect(() => {
    // A superseded load (another page, or StrictMode's second run) must
    // not overwrite or count against the current one.
    let current = true;
    const fetchData = async () => {
      try {
        const result = await api.get(
          `/${entity}?page=${currentPage}&limit=${itemsPerPage}`,
        );
        if (!current) return;
        setContentItems(result.data.data);
        setTotalPages(result.data.totalPages);
        setError(null);
        setFailures(0);
      } catch (err: unknown) {
        if (!current) return;
        setFailures((n) => n + 1);
        // Only the API's own message is worth showing; transport text such
        // as "Network Error" means nothing to a reader.
        const reason = apiResponseMessage(err);
        setError(
          reason
            ? `Could not load the ${entity} list: ${reason}`
            : `Could not load the ${entity} list. Please try again later.`,
        );
      } finally {
        if (current) setRetrying(false);
      }
    };

    fetchData();
    return () => {
      current = false;
    };
  }, [entity, currentPage, attempt]);

  const handlePageChange = (newPage: number) => {
    if (newPage > 0 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };
  const contentItemTitle = (item: ContentItem): string => {
    return titleFields.map((field) => item[field]).join(' ');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <ContentListTopBar entity={entity} />
      {error ? (
        // An outage is not an empty list, so the list is not shown.
        <RequestError
          message={error}
          failures={failures}
          retrying={retrying}
          onRetry={() => {
            if (retrying) return;
            setRetrying(true);
            setAttempt((n) => n + 1);
          }}
        />
      ) : (
        <>
          <ContentListItems
            entity={entity}
            contentItems={contentItems}
            contentItemTitle={contentItemTitle}
          />
          <Paginator
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
};

interface ContentListTopBarProps {
  entity: string;
}

/** Page heading with the action that adds a new item. */
const ContentListTopBar: FC<ContentListTopBarProps> = ({ entity }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
    <h1 className="font-heading text-4xl text-forma-text">
      {capitalizeFirstLetter(entity)}
    </h1>
    <Link
      href={`/${entity}/create`}
      className="inline-flex min-h-11 items-center rounded-control bg-forma-accent px-4 font-semibold text-forma-on-accent transition-colors duration-forma hover:bg-forma-accent-hover"
    >
      Add {entity}
    </Link>
  </div>
);

interface ContentListItemsProps {
  entity: string;
  contentItems: ContentItem[];
  contentItemTitle: (item: ContentItem) => string;
}

const iconLink =
  'inline-flex h-11 w-11 items-center justify-center rounded-control text-forma-muted transition-colors duration-forma hover:bg-forma-subtle hover:text-forma-accent-text';

/** The items of the current page as cards with edit and delete actions. */
const ContentListItems: FC<ContentListItemsProps> = ({
  entity,
  contentItems = [],
  contentItemTitle,
}) => {
  if (contentItems.length === 0) {
    return <p className="text-forma-muted">No content items available.</p>;
  }

  return (
    <ul className="space-y-3">
      {contentItems.map((contentItem) => {
        const title = contentItemTitle(contentItem);
        return (
          <Card
            as="li"
            key={contentItem.id}
            className="flex items-center justify-between gap-4"
          >
            {entity === 'book' && (
              // The title link beside it names the book.
              <span aria-hidden="true" className="shrink-0">
                <BookCover
                  id={Number(contentItem.id)}
                  title={title}
                  width={48}
                  className="!rounded-md"
                />
              </span>
            )}
            <Link
              href={`/${entity}/${contentItem.id}`}
              className="mr-auto font-heading text-xl text-forma-text underline-offset-4 hover:text-forma-accent-text hover:underline"
            >
              {title}
            </Link>
            <div className="flex shrink-0">
              <Link
                href={`/${entity}/${contentItem.id}/edit`}
                aria-label={`Edit ${title}`}
                className={iconLink}
              >
                <PencilIcon />
              </Link>
              <Link
                href={`/${entity}/${contentItem.id}/delete`}
                aria-label={`Delete ${title}`}
                className={iconLink}
              >
                <TrashIcon />
              </Link>
            </div>
          </Card>
        );
      })}
    </ul>
  );
};

const iconProps = {
  'aria-hidden': true,
  viewBox: '0 0 24 24',
  className: 'h-5 w-5 fill-none stroke-current',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const PencilIcon = () => (
  <svg {...iconProps}>
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  </svg>
);

const TrashIcon = () => (
  <svg {...iconProps}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

export default ContentItemPage;

const Paginator: FC<{
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}> = ({ currentPage, totalPages, onPageChange }) => (
  <nav
    aria-label="Pagination"
    className="mt-6 flex items-center justify-between gap-4"
  >
    <Button
      variant="secondary"
      onPress={() => onPageChange(currentPage - 1)}
      disabled={currentPage <= 1}
    >
      Previous
    </Button>
    <span className="text-forma-muted">
      Page {currentPage} of {totalPages}
    </span>
    <Button
      variant="secondary"
      onPress={() => onPageChange(currentPage + 1)}
      disabled={currentPage >= totalPages}
    >
      Next
    </Button>
  </nav>
);
