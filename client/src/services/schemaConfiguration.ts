import { z } from 'zod';

// Configure before shared schemas initialize. Zod's JIT capability probe uses
// Function(), which strict browser CSP blocks even when fallback parsing works.
z.config({ jitless: true });
