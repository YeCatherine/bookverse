import { useParams, useRouter } from 'next/navigation';
import { apiErrorMessage } from '@/lib/api';
import { accountApi } from '@/lib/account';
import { EditorsOnly } from '@/components/account/EditorsOnly';
import { RequestError } from '@/components/ui/RequestError';
import React, { useState } from 'react';
import { Button, Card } from '@forma/ui';
import { DeleteFormEntityHeader } from '@/components/ui/DeleteFormEntityHeader';

/**
 * Component for deleting a specified entity.
 *
 * @param {object} props - Component props.
 * @param {string} props.entity - The type of entity to delete (e.g., 'author').
 * The id comes from the route (`/<entity>/[id]/delete`).
 *
 * @returns {JSX.Element} A component for deleting an entity.
 */
const DeleteEntityForm = ({ entity = 'author' }: { entity: string }) => {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setError(null);
    try {
      await accountApi.delete(`/${entity}/${id}`);
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <DeleteFormEntityHeader entity={entity} />
      {error && <RequestError message={error} />}
      <Card>
        <p>This cannot be undone.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="danger" onPress={handleDelete}>
            Yes, Delete
          </Button>
          <Button variant="secondary" onPress={() => router.push(`/${entity}`)}>
            No, Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
};

/** The form, for editors only (see EditorsOnly). */
const DeleteEntityFormForEditors = (
  props: React.ComponentProps<typeof DeleteEntityForm>,
) => (
  <EditorsOnly>
    <DeleteEntityForm {...props} />
  </EditorsOnly>
);
export default DeleteEntityFormForEditors;
