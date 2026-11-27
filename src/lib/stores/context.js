import { createContext } from 'svelte';

// Each root layout owns its demo state; nothing is shared between SSR requests.
export const [getFarmDemo, setFarmDemo] = createContext();
