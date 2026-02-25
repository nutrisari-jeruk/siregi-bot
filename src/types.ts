export interface Coords {
	x: number;
	y: number;
}

export type LoginMode = 'fingerprint' | 'face-recognition';

export interface AppConfig {
	win_title: string;
	app_path: string;
	login_mode: LoginMode;
	/** If set, after login use this title for card flow and exit checks (e.g. app renames window). */
	win_title_after_login?: string;
	coords: {
		firstInput: Coords;
		cardInput: Coords;
	};
}

export interface FlowParams {
	config: AppConfig;
	username: string;
	password: string;
	card_number: string;
	exit: boolean;
	wait?: number;
}

export interface FlowResult {
	success: boolean;
	message: string;
}

export interface LaunchResult {
	already_open: boolean;
	win_pos: { top: number; left: number };
}
