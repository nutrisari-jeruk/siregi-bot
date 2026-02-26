import type { AppConfig } from './types.js';

export const host = process.env.SERVER_HOST || '0.0.0.0';
export const port = Number(process.env.SERVER_PORT) || 3000;

export const fingerprintConfig: AppConfig = {
	win_title: process.env.FP_WIN_TITLE || 'Aplikasi Registrasi Sidik Jari',
	app_path:
		process.env.FP_INS_PATH ||
		'C:\\Program Files (x86)\\BPJS Kesehatan\\Aplikasi Sidik Jari BPJS Kesehatan\\After.exe',
	login_mode: 'fingerprint',
	coords: {
		firstInput: { x: 223, y: 179 },
		cardInput: { x: 223, y: 121 }
	}
};

export const faceConfig: AppConfig = {
	win_title: process.env.FC_WIN_TITLE || 'Login',
	app_path: process.env.FC_INS_PATH || 'D:\\frista\\frista.exe',
	login_mode: 'face-recognition',
	win_title_after_login: process.env.FC_WIN_TITLE_AFTER_LOGIN || 'Frista',
	coords: {
		firstInput: {
			x: Number(process.env.FC_COORD_FIRST_X) || 223,
			y: Number(process.env.FC_COORD_FIRST_Y) || 179
		},
		cardInput: {
			x: Number(process.env.FC_COORD_CARD_X) || 223,
			y: Number(process.env.FC_COORD_CARD_Y) || 121
		}
	}
};
