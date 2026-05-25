# Django Project README

Подробная карта backend-проекта, приложений, моделей, API, платежных потоков, webhook/callback и фоновых задач находится в [docs/project_overview.md](docs/project_overview.md).

Подробный разбор приложения интеграций (`apps.integration`) находится в [docs/integration_deep_dive.md](docs/integration_deep_dive.md).

## Project Overview

A Django web application with REST API capabilities, monitoring, and enhanced administration features. Built with modern development practices and extensible architecture.

## Features

- **Core Framework**: Django 5.2.1
- **REST API**: Django REST Framework (v3.16.0)
- **Authentication**: JWT via `djangorestframework_simplejwt`
- **API Documentation**: Swagger/ReDoc through `drf-yasg`
- **Admin Dashboard**: Modern UI with `django-jazzmin`
- **Cross-Origin Support**: `django-cors-headers` for CORS policies
- **Monitoring**: Prometheus integration with `django-prometheus`
- **Environment Management**: `environs` + `python-dotenv`
- **Image Processing**: `Pillow` support
- **Data Validation**: `marshmallow` serialization
- **Dependency Management**: Strict versioning via `requirements.txt`

## Requirements

- Python 3.8+
- Database (SQLite/PostgreSQL/MySQL)
- Node.js (optional for frontend tooling)

## Quick Start

```bash
# Clone repository
git clone https://github.com/yourusername/project.git
cd project

# Setup virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
nano .env  # Edit with your settings

# Initialize database
python manage.py migrate

# Create admin user
python manage.py createsuperuser

# Start development server
python manage.py runserver
