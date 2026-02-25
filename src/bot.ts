import bot from 'node-autoit-koffi';
import { setTimeout } from 'node:timers/promises';
import type { AppConfig, FlowParams, FlowResult, LaunchResult } from './types.js';

const WIN_TITLE_MATCH_MODE = 'WinTitleMatchMode';
const MATCH_SUBSTRING = 2;

export async function launch_and_activate(config: Pick<AppConfig, 'win_title' | 'app_path'>): Promise<LaunchResult> {
	const { win_title, app_path } = config;

	await bot.opt(WIN_TITLE_MATCH_MODE, MATCH_SUBSTRING);

	const already_open = await bot.winExists(win_title);
	if (!already_open) {
		await bot.run(app_path);
		const appeared = await bot.winWait(win_title, '', 30);
		if (!appeared) throw new Error('Timeout waiting for application to open');
	}

	await bot.winActivate(win_title);
	const activated = await bot.winWaitActive(win_title, '', 10);
	if (!activated) throw new Error('Timeout waiting for application to be active');

	const win_pos = await bot.winGetPos(win_title);
	if (!win_pos) throw new Error('Failed to get window position');

	return { already_open: Boolean(already_open), win_pos };
}

export async function run_login_and_card_flow(params: FlowParams): Promise<FlowResult> {
	const { config, username, password, card_number, exit, wait } = params;
	const { win_title, coords } = config;
	const { already_open, win_pos } = await launch_and_activate(config);
	const { top, left } = win_pos;

	if (exit) {
		await bot.winSetOnTop(win_title, '', 1);
	}

	if (!already_open) {
		await bot.mouseMove(left + coords.firstInput.x, top + coords.firstInput.y, 0);
		await bot.mouseClick('left');

		await setTimeout(1000);

		await bot.send('^a');
		await bot.send('{BACKSPACE}');
		await bot.send(String(username));

		await bot.send('{TAB}');

		await bot.send('^a');
		await bot.send('{BACKSPACE}');
		await bot.send(String(password));

		await bot.send('{ENTER}');

		await setTimeout(Number(wait) || 3_593);
	}

	await bot.mouseMove(left + coords.cardInput.x, top + coords.cardInput.y, 0);
	await bot.mouseClick('left');
	await bot.send('^a');
	await bot.send('{BACKSPACE}');
	await bot.send(String(card_number));

	if (exit) {
		const max_wait_ms = 60000;
		const poll_interval_ms = 300;
		let elapsed = 0;

		while (elapsed < max_wait_ms) {
			const still_open = await bot.winExists(win_title);
			if (!still_open) {
				return { success: true, message: 'card_number sent, window closed' };
			}

			const is_active = await bot.winActive(win_title, '');
			if (!is_active) {
				await bot.winSetOnTop(win_title, '', 0);
				await bot.winSetState(win_title, '', 6);
				return { success: true, message: 'card_number sent, window minimized' };
			}

			await setTimeout(poll_interval_ms);
			elapsed += poll_interval_ms;
		}

		await bot.winSetOnTop(win_title, '', 0);
		await bot.winSetState(win_title, '', 6);
		return { success: true, message: 'card_number sent, timeout reached' };
	}

	return { success: true, message: 'card_number sent' };
}
