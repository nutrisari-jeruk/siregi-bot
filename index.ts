import { createApp } from './src/server.js';
import { host, port } from './src/config.js';

const app = createApp();
const server = app.listen(port, host, () => {
	console.log(`Server running at http://${host}:${port}`);
});

server.on('error', (err) => {
	console.error('Server error:', err);
});

function shutdown() {
	server.close(() => {
		process.exit(0);
	});
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

process.on('unhandledRejection', (reason, promise) => {
	console.error('Unhandled Rejection at:', promise, 'reason:', reason);
	process.exit(1);
});
