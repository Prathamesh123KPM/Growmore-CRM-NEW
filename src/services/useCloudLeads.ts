import { useSyncExternalStore } from 'react';
import { subscribeToCloudLeads } from './cloudLeadStore';
import { getCloudLeads } from './cloudLeadState';
const subscribe = (changed: () => void) => subscribeToCloudLeads(() => changed());
export function useCloudLeads() { return useSyncExternalStore(subscribe, getCloudLeads, getCloudLeads); }
