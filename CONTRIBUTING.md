# Contributing to FinTrack

## Development Setup

1. Clone the repository
   ```bash
   git clone https://github.com/PohTeyToe/FinTrack.git
   cd FinTrack
   ```
2. Copy `.env.example` to `.env` and configure database credentials
3. Install backend dependencies: `pip install -r backend/requirements.txt`
4. Run migrations: `cd backend && python manage.py migrate`
5. Seed demo data: `python manage.py loaddata fixtures/demo_data.json` (in `backend/`)
6. Start the backend: `python manage.py runserver` (in `backend/`)
7. Install frontend dependencies, in the repository root: `npm install`
8. Start the frontend: `npm run dev`

## Running Tests

```bash
# Backend tests
cd backend && pytest

# Frontend tests
npm test
```

## Code Style

- Python: follow PEP 8, use type hints for function signatures
- TypeScript: strict mode, checked by `npm run build`
- Commit messages: conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`)

## Pull Request Process

1. Create a feature branch from `main`
2. Write tests for new functionality
3. Ensure all tests pass locally
4. Update documentation if adding new API endpoints
5. Submit a PR with a clear description of changes
