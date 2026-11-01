import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Note = { id: string; title: string; body: string | null; link: string | null; created_at: string };
const SEEN = "kx-notifications-seen";

/** Header bell: live in-app notifications (coupon announcements and more). */
export function NotificationBell() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [seenAt, setSeenAt] = useState<number>(Date.now());

  useEffect(() => { setSeenAt(Number(localStorage.getItem(SEEN) ?? 0)); }, []);

  const { data: notes = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications")
        .select("id,title,body,link,created_at").order("created_at", { ascending: false }).limit(15);
      if (error) throw error;
      return (data ?? []) as Note[];
    },
  });

  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`notifications-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, qc]);

  const unread = notes.filter((n) => new Date(n.created_at).getTime() > seenAt).length;

  function onOpen(open: boolean) {
    if (!open || !notes.length) return;
    const t = Date.now();
    localStorage.setItem(SEEN, String(t));
    setSeenAt(t);
  }

  return (
    <Popover onOpenChange={onOpen}>
      <PopoverTrigger asChild>
        <button className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted relative" aria-label="Notifications">
          <Bell size={18} />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-accent text-accent-foreground text-[10px] font-bold">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="px-4 py-3 border-b font-semibold text-sm">Notifications</div>
        {!user ? (
          <p className="p-4 text-sm text-muted-foreground">Sign in to see your notifications.</p>
        ) : notes.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">You're all caught up.</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => { if (n.link) navigate({ href: n.link }); }}
                  className="w-full text-left px-4 py-3 hover:bg-muted border-b last:border-0">
                  <div className="text-sm font-medium">{n.title}</div>
                  {n.body && <div className="text-xs text-muted-foreground">{n.body}</div>}
                  <div className="text-[10px] text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
