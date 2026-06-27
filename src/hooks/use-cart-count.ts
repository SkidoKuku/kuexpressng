import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCart } from "@/lib/cart.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";

export function useCartCount() {
  const { user } = useAuth();
  const fetchCart = useServerFn(getCart);
  const qc = useQueryClient();

  const { data = [] } = useQuery({
    queryKey: ["cart"],
    queryFn: () => fetchCart(),
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`cart-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cart_items", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["cart"] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, qc]);

  return data.reduce((s, i) => s + (i.qty ?? 0), 0);
}
