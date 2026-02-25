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
		if (config.login_mode === 'fingerprint') {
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
		} else {
			await bot.send(String(username));
			await bot.send('{TAB}');
			await bot.send(String(password));
			await bot.send('{TAB}');
			await bot.send(' ');
		}
		await setTimeout(Number(wait) || 3_593);
	}

	let effectiveTitle = win_title;
	let effectivePos = win_pos;
	if (!already_open && config.win_title_after_login) {
		const appeared = await bot.winWait(config.win_title_after_login, '', 15);
		if (appeared) {
			await bot.winActivate(config.win_title_after_login);
			const activated = await bot.winWaitActive(config.win_title_after_login, '', 5);
			if (activated) {
				const pos = await bot.winGetPos(config.win_title_after_login);
				if (pos) {
					effectiveTitle = config.win_title_after_login;
					effectivePos = pos;
				}
			}
		}
	}

	const { top: topEff, left: leftEff } = effectivePos;
	await bot.mouseMove(leftEff + coords.cardInput.x, topEff + coords.cardInput.y, 0);
	await bot.mouseClick('left');
	await bot.send('^a');
	await bot.send('{BACKSPACE}');
	await bot.send(String(card_number));

	if (exit) {
		await bot.winActivate(effectiveTitle);
		await setTimeout(500);
		const max_wait_ms = 60_000;
		const poll_interval_ms = 300;
		let elapsed = 0;

		while (elapsed < max_wait_ms) {
			const still_open = await bot.winExists(effectiveTitle);
			if (!still_open) {
				return { success: true, message: 'card_number sent, window closed' };
			}

			const is_active = await bot.winActive(effectiveTitle, '');
			const minimize_on_focus_loss = config.login_mode === 'fingerprint';
			if (!is_active && minimize_on_focus_loss) {
				await bot.winSetOnTop(effectiveTitle, '', 0);
				await bot.winSetState(effectiveTitle, '', 6);
				return { success: true, message: 'card_number sent, window minimized' };
			}

			await setTimeout(poll_interval_ms);
			elapsed += poll_interval_ms;
		}

		await bot.winSetOnTop(effectiveTitle, '', 0);
		if (config.login_mode === 'face-recognition') {
			await bot.winClose(effectiveTitle, '');
			return { success: true, message: 'card_number sent, app closed' };
		}
		await bot.winSetState(effectiveTitle, '', 6);
		return { success: true, message: 'card_number sent, timeout reached' };
	}

	return { success: true, message: 'card_number sent' };
}
