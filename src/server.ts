import { createRequire } from 'node:module';
import express, { type Request, type Response, type NextFunction } from 'express';
import { host, fingerprintConfig, faceConfig } from './config.js';
import { run_login_and_card_flow } from './bot.js';
import type { AppConfig, FlowResult } from './types.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { description: string };

const BODY_SIZE_LIMIT = '1mb';

function cors(_req: Request, res: Response, next: NextFunction): void {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
	res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
	next();
}

function toString(v: string | string[] | undefined): string {
	if (v === undefined) return '';
	return Array.isArray(v) ? v[0] ?? '' : v;
}

function handleFingerprint(config: AppConfig) {
	return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
		const username = toString(req.body?.username);
		const password = toString(req.body?.password);
		const card_number = toString(req.body?.card_number);
		const exit = req.body?.exit === 'true';
		const wait = req.body?.wait != null ? Number(toString(req.body?.wait)) : undefined;

		if (!username || !password || !card_number) {
			res.status(400).json({
				message: 'username, password, and card_number are required fields'
			});
			return;
		}

		const clientIp = req.socket?.remoteAddress ?? 'unknown';
		console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} from ${clientIp}`);

		try {
			const result: FlowResult = await run_login_and_card_flow({
				config,
				username,
				password,
				card_number,
				exit,
				wait
			});
			res.status(200).json(result);
		} catch (err) {
			next(err);
		}
	};
}

export function createApp(): express.Express {
	const app = express();

	app.use(cors);
	app.use(express.urlencoded({ extended: false, limit: BODY_SIZE_LIMIT }));

	app.get('/', (_req, res) => {
		res.status(200).json({ message: pkg.description });
	});

	app.post('/', handleFingerprint(fingerprintConfig));
	app.post('/fingerprint', handleFingerprint(fingerprintConfig));

	app.post('/face-recognition', (req, res, next) => {
		if (!faceConfig.win_title || !faceConfig.app_path) {
			res.status(400).json({
				message:
					'FC_WIN_TITLE and FC_INS_PATH environment variables are required for face recognition'
			});
			return;
		}
		return handleFingerprint(faceConfig)(req, res, next);
	});

	app.use((_req, res) => {
		res.status(404).json({ message: 'Not found' });
	});

	app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
		console.error(err);
		const message = err instanceof Error ? err.message : 'Internal server error';
		const status = (err as { status?: number }).status === 413 ? 413 : 500;
		res.status(status).json({ message });
	});

	return app;
}
