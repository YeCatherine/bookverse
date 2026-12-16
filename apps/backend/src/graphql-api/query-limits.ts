import type { ApolloServerPlugin } from '@apollo/server';
import {
  type FieldNode,
  type FragmentDefinitionNode,
  getArgumentValues,
  getNamedType,
  getNullableType,
  GraphQLError,
  type GraphQLNamedType,
  type GraphQLSchema,
  isListType,
  isObjectType,
  isInterfaceType,
  Kind,
  type OperationDefinitionNode,
  type SelectionSetNode,
} from 'graphql';
import { MAX_PAGE_SIZE } from './pagination.args';

/**
 * Nested fields on the longest path, the leaf included:
 * `{ books { totalCount } }` has depth 2. Seven allows a list of authors with
 * a page of each one's books (authors → edges → node → books → edges → node
 * → title) and nothing deeper, so the Book.author ↔ Author.books cycle
 * cannot be followed a second time.
 */
export const MAX_DEPTH = 7;

/**
 * Objects a query may ask for at most, counting every list as full: a page
 * multiplies what is under its edges by its `first`. 100 books with their
 * authors cost 302; 100 authors with 100 books each cost 20,301.
 */
export const MAX_COST = 2000;

export type QueryLimits = { maxDepth: number; maxCost: number };

type Fragments = Record<string, FragmentDefinitionNode>;

/**
 * Refuses a query that is too deep or would fetch too much, after it parsed
 * and validated and before any resolver runs. Variables count: `first: $n`
 * is measured with the value sent.
 */
export function queryLimitsPlugin(
  limits: QueryLimits = { maxDepth: MAX_DEPTH, maxCost: MAX_COST },
): ApolloServerPlugin {
  return {
    async requestDidStart() {
      return {
        async didResolveOperation({ document, operation, schema, request }) {
          const fragments: Fragments = {};
          for (const definition of document.definitions) {
            if (definition.kind === Kind.FRAGMENT_DEFINITION) {
              fragments[definition.name.value] = definition;
            }
          }
          const depth = depthOf(operation.selectionSet, fragments);
          if (depth > limits.maxDepth) {
            throw tooComplex(
              `Query is ${depth} fields deep; the limit is ${limits.maxDepth}`,
            );
          }
          const cost = costOf(
            operation,
            schema,
            fragments,
            request.variables ?? {},
          );
          if (cost > limits.maxCost) {
            throw tooComplex(
              `Query would fetch about ${cost} objects; the limit is ${limits.maxCost}. Ask for smaller pages`,
            );
          }
        },
      };
    },
  };
}

const tooComplex = (message: string) =>
  new GraphQLError(message, {
    extensions: { code: 'QUERY_TOO_COMPLEX', http: { status: 400 } },
  });

/** Fields of a selection set, with fragments inlined (no type narrowing). */
function* fieldsOf(
  selectionSet: SelectionSetNode,
  fragments: Fragments,
): Generator<{ field: FieldNode; typeCondition?: string }> {
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      yield { field: selection };
    } else {
      const fragment =
        selection.kind === Kind.INLINE_FRAGMENT
          ? selection
          : fragments[selection.name.value];
      if (!fragment) continue;
      for (const inner of fieldsOf(fragment.selectionSet, fragments)) {
        yield {
          ...inner,
          typeCondition:
            inner.typeCondition ?? fragment.typeCondition?.name.value,
        };
      }
    }
  }
}

function depthOf(selectionSet: SelectionSetNode, fragments: Fragments): number {
  let deepest = 0;
  for (const { field } of fieldsOf(selectionSet, fragments)) {
    if (field.name.value === '__typename') continue;
    const below = field.selectionSet
      ? depthOf(field.selectionSet, fragments)
      : 0;
    deepest = Math.max(deepest, 1 + below);
  }
  return deepest;
}

/**
 * Objects the query can return. A field with a `first` argument sets the
 * size of the next list below it (its edges); any other list counts as a
 * full page. Scalars are free.
 */
function costOf(
  operation: OperationDefinitionNode,
  schema: GraphQLSchema,
  fragments: Fragments,
  variables: Record<string, unknown>,
): number {
  const root =
    operation.operation === 'mutation'
      ? schema.getMutationType()
      : operation.operation === 'subscription'
        ? schema.getSubscriptionType()
        : schema.getQueryType();
  const walk = (
    selectionSet: SelectionSetNode,
    parent: GraphQLNamedType | null | undefined,
    multiplier: number,
    pageSize: number | null,
  ): number => {
    let total = 0;
    for (const { field, typeCondition } of fieldsOf(selectionSet, fragments)) {
      if (!field.selectionSet) continue;
      const owner = typeCondition ? schema.getType(typeCondition) : parent;
      const definition =
        owner && (isObjectType(owner) || isInterfaceType(owner))
          ? owner.getFields()[field.name.value]
          : undefined;
      if (!definition) continue;
      const isList = isListType(getNullableType(definition.type));
      const count = isList
        ? multiplier * (pageSize ?? MAX_PAGE_SIZE)
        : multiplier;
      const first = pageSizeOf(definition, field, variables);
      total +=
        count +
        walk(
          field.selectionSet,
          getNamedType(definition.type),
          count,
          isList ? null : first ?? pageSize,
        );
    }
    return total;
  };
  return walk(operation.selectionSet, root, 1, null);
}

/** The page size a connection field asks for, kept within 1…MAX_PAGE_SIZE. */
function pageSizeOf(
  definition: Parameters<typeof getArgumentValues>[0],
  field: FieldNode,
  variables: Record<string, unknown>,
): number | null {
  if (!definition.args.some((arg) => arg.name === 'first')) return null;
  let first: unknown;
  try {
    first = getArgumentValues(definition, field, variables).first;
  } catch {
    // Bad arguments are reported when the query runs.
    first = undefined;
  }
  return typeof first === 'number' && Number.isFinite(first)
    ? Math.min(Math.max(Math.trunc(first), 1), MAX_PAGE_SIZE)
    : MAX_PAGE_SIZE;
}
