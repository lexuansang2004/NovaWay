import { createContext } from 'react';
import { unavailableJourneySafetySource, type JourneySafetySource } from '@/services/journeySafety';
export const JourneySafetyContext = createContext<{source:JourneySafetySource;mode:'live'|'fixture'}>({source:unavailableJourneySafetySource,mode:'live'});
