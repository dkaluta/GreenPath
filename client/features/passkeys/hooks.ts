import type {
  PasskeyProvider,
  PasskeyProviderItem,
} from "@shared/schemas/passkey";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";

/** One of the person's passkeys, as the settings list shows it. */
export type Passkey = {
  id: string;
  /** The name the person gave it, if any. */
  name: string | null;
  createdAt: string;
  /** Who made it, from its AAGUID; null for a plain key icon. */
  provider: PasskeyProvider | null;
};

/** What a passkey is called on screen: its own name, else its provider's. */
export function passkeyName(passkey: Passkey): string {
  return passkey.name ?? passkey.provider?.name ?? t.auth.passkeys.unnamed;
}

export const passkeyKeys = {
  list: (userId: string) => ["passkeys", userId] as const,
};

/**
 * The signed-in person's passkeys: Supabase's list (ids, names, dates),
 * with who made each from our server (server/routes/passkeys.ts). Without
 * the providers the list still shows, with plain key icons.
 */
export function usePasskeys() {
  const { user } = useAuth();
  return useQuery({
    queryKey: passkeyKeys.list(user?.id ?? ""),
    enabled: user !== null,
    queryFn: async (): Promise<Passkey[]> => {
      const [list, providers] = await Promise.all([
        supabase.auth.passkey.list(),
        api<PasskeyProviderItem[]>("/api/passkeys").catch((error: unknown) => {
          console.error("Could not load the passkeys' providers:", error);
          return [];
        }),
      ]);
      if (list.error) throw list.error;
      const byId = new Map(providers.map((p) => [p.passkeyId, p.provider]));
      return list.data
        .map((passkey) => ({
          id: passkey.id,
          name: passkey.friendly_name?.trim() || null,
          createdAt: passkey.created_at,
          provider: byId.get(passkey.id.toLowerCase()) ?? null,
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
  });
}

/** Gives a passkey a name of the person's own. Supabase allows 120 characters. */
export function useRenamePasskey() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.auth.passkey.update({
        passkeyId: id,
        friendlyName: name,
      });
      if (error) throw error;
    },
    onSuccess: (_data, { id, name }) => {
      queryClient.setQueryData<Passkey[]>(
        passkeyKeys.list(user?.id ?? ""),
        (old) => old?.map((p) => (p.id === id ? { ...p, name } : p)),
      );
    },
  });
}

/**
 * Removes a passkey from the account, then forgets its provider. The screen
 * never offers to remove the last one: without a passkey there is no way in
 * but the recovery email.
 */
export function useRemovePasskey() {
  const { user, setPasskeyCount } = useAuth();
  const queryClient = useQueryClient();
  const key = passkeyKeys.list(user?.id ?? "");
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.auth.passkey.delete({ passkeyId: id });
      if (error) throw error;
      await api(`/api/passkeys/${id}`, { method: "DELETE" }).catch(
        (error: unknown) =>
          console.error("Could not forget the passkey's provider:", error),
      );
    },
    onSuccess: (_data, id) => {
      const next = queryClient
        .getQueryData<Passkey[]>(key)
        ?.filter((p) => p.id !== id);
      if (next) {
        queryClient.setQueryData(key, next);
        setPasskeyCount(next.length);
      } else {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
