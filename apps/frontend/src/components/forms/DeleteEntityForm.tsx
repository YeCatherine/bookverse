import { useParams, useRouter } from 'next/navigation';
import { api, apiErrorMessage } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import React, { useState } from 'react';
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
      await api.delete(`/${entity}/${id}`);
      router.push(`/${entity}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };
  return (
    <div className="flex flex-col items-center justify-center p-6">
      <DeleteFormEntityHeader entity={entity} />
      {error && <RequestError message={error} />}

      <div className="flex space-x-4">
        <button
          onClick={handleDelete}
          className="bg-red-500 text-white font-semibold px-4 py-2 rounded hover:bg-red-600 transition duration-300"
        >
          Yes, Delete
        </button>
        <button
          onClick={() => router.push(`/${entity}`)}
          className="bg-gray-300 text-gray-700 font-semibold px-4 py-2 rounded hover:bg-gray-400 transition duration-300"
        >
          No, Cancel
        </button>
      </div>
    </div>
  );
};
export default DeleteEntityForm;
