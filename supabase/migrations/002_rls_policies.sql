-- ============================================================================
-- JAMES GO: THE ALBERTA HUNT — PostgreSQL / Supabase Migration 002
-- Row Level Security (RLS) Policies — Private-by-Default Security Model
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_firm_member(target_firm_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.law_firm_memberships
    WHERE firm_id = target_firm_id AND user_id = auth.uid()
  );
$$;

-- Enable RLS across all user/group tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.law_firm_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitation_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capture_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisement_sightings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_inventories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multiplayer_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.territory_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_challenge_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bingo_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: read own profile or members of shared Law Firms; update only own safe profile fields (not XP/coins/role!)
CREATE POLICY "profiles_select_self_or_firm" ON public.profiles FOR SELECT
USING (
  id = auth.uid()
  OR public.is_admin()
  OR EXISTS (
    SELECT 1 FROM public.law_firm_memberships m1
    JOIN public.law_firm_memberships m2 ON m1.firm_id = m2.firm_id
    WHERE m1.user_id = auth.uid() AND m2.user_id = profiles.id
  )
);

-- Preferences: strictly owner only
CREATE POLICY "preferences_owner_only" ON public.player_preferences FOR ALL
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Law Firms: visible only to members or admins
CREATE POLICY "firms_member_select" ON public.law_firms FOR SELECT
USING (public.is_firm_member(id) OR public.is_admin());

-- Memberships: visible to firm peers or admins
CREATE POLICY "memberships_firm_select" ON public.law_firm_memberships FOR SELECT
USING (public.is_firm_member(firm_id) OR public.is_admin());

-- Invitation Codes: visible only to firm partners or admins
CREATE POLICY "invites_partner_only" ON public.invitation_codes FOR SELECT
USING (
  public.is_admin() OR EXISTS (
    SELECT 1 FROM public.law_firm_memberships
    WHERE firm_id = invitation_codes.firm_id AND user_id = auth.uid() AND role = 'partner'
  )
);

-- Captures: private to owner or admins (raw photos never exposed publicly!)
CREATE POLICY "captures_owner_or_admin" ON public.capture_submissions FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

-- Verification Results: owner of capture or admin
CREATE POLICY "verifications_owner_or_admin" ON public.verification_results FOR SELECT
USING (
  public.is_admin() OR EXISTS (
    SELECT 1 FROM public.capture_submissions c
    WHERE c.id = verification_results.capture_id AND c.user_id = auth.uid()
  )
);

-- Advertisements: verified active/stale map entries visible to authenticated players (never raw user locations)
CREATE POLICY "ads_authenticated_read" ON public.advertisements FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Player-owned ledgers and collections: strictly read-only to owner/admin; ALL writes happen server-side via service role!
CREATE POLICY "collections_owner_read" ON public.player_collections FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "xp_tx_owner_read" ON public.xp_transactions FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "coin_tx_owner_read" ON public.coin_transactions FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "inventories_owner_read" ON public.player_inventories FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "interactions_firm_read" ON public.multiplayer_interactions FOR SELECT
USING (public.is_firm_member(firm_id) OR public.is_admin());

CREATE POLICY "territories_firm_read" ON public.territory_claims FOR SELECT
USING (public.is_firm_member(firm_id) OR public.is_admin());

CREATE POLICY "challenge_progress_owner_read" ON public.player_challenge_progress FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "achievements_owner_read" ON public.player_achievements FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "bingo_owner_read" ON public.bingo_boards FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_owner_all" ON public.notifications FOR ALL
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "store_purchases_owner_read" ON public.store_purchases FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "reports_reporter_or_admin" ON public.moderation_reports FOR SELECT
USING (reporter_id = auth.uid() OR public.is_admin());

CREATE POLICY "audit_logs_admin_only" ON public.audit_logs FOR SELECT
USING (public.is_admin());
