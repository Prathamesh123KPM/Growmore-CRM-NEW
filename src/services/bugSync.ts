import { supabase, createRealtimeChannel } from '../supabase';
import { BugRecord, BugStatus } from '../types/bugs';

/**
 * Sync a new bug report to Supabase (Real-time live multi-user sync)
 */
export async function syncBugToFirebase(bug: BugRecord): Promise<boolean> {
  try {
    const cleanBug = {
      ...bug,
      updatedAt: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('bug_reports')
      .upsert({
        id: bug.id,
        title: bug.title || 'Bug Report',
        severity: bug.severity || 'medium',
        status: bug.status || 'OPEN',
        url: bug.url || null,
        data: cleanBug,
        updated_at: new Date().toISOString()
      });

    if (error) {
      console.warn('[Supabase Bug Sync] Error:', error.message);
      return false;
    }
    return true;
  } catch (error: any) {
    console.warn('[Supabase Bug Sync] Notice:', error.message || error);
    return false;
  }
}

/**
 * Subscribe to real-time live bug reports across all team members on any live domain
 */
export function subscribeToFirebaseBugs(
  onBugsUpdated: (bugs: BugRecord[]) => void
): () => void {
  try {
    const fetchBugs = async () => {
      const { data, error } = await supabase
        .from('bug_reports')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        const liveBugs = data.map(r => (r.data || r) as BugRecord);
        onBugsUpdated(liveBugs);
      }
    };

    fetchBugs();

    const channel = createRealtimeChannel('crm_bugs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bug_reports' },
        () => {
          fetchBugs();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  } catch (err: any) {
    console.warn('[Supabase Bug Sync] Subscription error:', err.message);
    return () => {};
  }
}

/**
 * Delete a bug report from Supabase
 */
export async function deleteBugFromFirebase(bugId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('bug_reports')
      .delete()
      .eq('id', bugId);

    return !error;
  } catch (err) {
    return false;
  }
}

/**
 * Update bug report status
 */
export async function updateBugStatusInFirebase(
  bugId: string,
  status: BugStatus,
  adminNotes?: string
): Promise<boolean> {
  try {
    const { data: existing } = await supabase
      .from('bug_reports')
      .select('data')
      .eq('id', bugId)
      .maybeSingle();

    const updatedData = {
      ...(existing?.data || {}),
      status,
      adminNotes: adminNotes ?? existing?.data?.adminNotes,
      updatedAt: new Date().toISOString()
    };

    const { error } = await supabase
      .from('bug_reports')
      .update({
        status,
        data: updatedData,
        updated_at: new Date().toISOString()
      })
      .eq('id', bugId);

    return !error;
  } catch (err) {
    return false;
  }
}
