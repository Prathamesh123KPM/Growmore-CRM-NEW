import { supabase, createRealtimeChannel, isSupabaseQuotaBlocked } from '../supabase';
import { db, doc, setDoc, deleteDoc, updateDoc, collection, onSnapshot } from '../firebase';
import { BugRecord, BugStatus } from '../types/bugs';

/**
 * Sync a new bug report to Firestore & Supabase (Real-time live multi-user sync)
 */
export async function syncBugToFirebase(bug: BugRecord): Promise<boolean> {
  const cleanBug = {
    ...bug,
    updatedAt: new Date().toISOString(),
  };

  let firestoreOk = false;
  try {
    await setDoc(doc(db, 'bug_reports', bug.id), cleanBug);
    firestoreOk = true;
  } catch (err: any) {
    console.warn('[Firestore Bug Sync] Notice:', err?.message || err);
  }

  if (isSupabaseQuotaBlocked()) return firestoreOk;

  try {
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
      return firestoreOk;
    }
    return true;
  } catch (error: any) {
    console.warn('[Supabase Bug Sync] Notice:', error.message || error);
    return firestoreOk;
  }
}

/**
 * Subscribe to real-time live bug reports across all team members on any live domain
 */
export function subscribeToFirebaseBugs(
  onBugsUpdated: (bugs: BugRecord[]) => void
): () => void {
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(collection(db, 'bug_reports'), (snap) => {
      if (!snap.empty) {
        const list: BugRecord[] = [];
        snap.forEach(d => {
          const b = d.data() as BugRecord;
          if (b?.id) list.push(b);
        });
        if (list.length > 0) {
          list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          onBugsUpdated(list);
        }
      }
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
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

      channel = createRealtimeChannel('crm_bugs')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bug_reports' },
          () => {
            fetchBugs();
          }
        )
        .subscribe();
    } catch (err: any) {
      console.warn('[Supabase Bug Sync] Subscription error:', err.message);
    }
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
  };
}

/**
 * Delete a bug report from Firestore & Supabase
 */
export async function deleteBugFromFirebase(bugId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, 'bug_reports', bugId));
  } catch {}
  if (isSupabaseQuotaBlocked()) return true;
  try {
    const { error } = await supabase
      .from('bug_reports')
      .delete()
      .eq('id', bugId);

    return !error;
  } catch (err) {
    return true;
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
    await updateDoc(doc(db, 'bug_reports', bugId), {
      status,
      ...(adminNotes !== undefined ? { adminNotes } : {}),
      updatedAt: new Date().toISOString()
    });
  } catch {}
  if (isSupabaseQuotaBlocked()) return true;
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
    return true;
  }
}
