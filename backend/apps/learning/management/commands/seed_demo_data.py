"""Populate a coherent, idempotent development dataset."""

import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User
from apps.learning.models import Category, Course, CourseEnrollment, CourseModule


class Command(BaseCommand):
    help = "Cria dados de demonstracao para desenvolvimento local."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_demo_data so pode rodar com DJANGO_DEBUG=true.")

        teacher_password = os.getenv("SEED_TEACHER_PASSWORD")
        student_password = os.getenv("SEED_STUDENT_PASSWORD")

        if not teacher_password or not student_password:
            raise CommandError(
                "Defina SEED_TEACHER_PASSWORD e SEED_STUDENT_PASSWORD no ambiente local.",
            )

        teacher, _ = User.objects.get_or_create(
            email="professor.cps@etec.sp.gov.br",
            defaults={
                "first_name": "Marina",
                "last_name": "CPS",
                "role": User.Role.TEACHER,
            },
        )
        teacher.role = User.Role.TEACHER
        teacher.set_password(teacher_password)
        teacher.save()

        student, _ = User.objects.get_or_create(
            email="aluno.cps@etec.sp.gov.br",
            defaults={
                "first_name": "Ana",
                "last_name": "Silva",
                "role": User.Role.STUDENT,
            },
        )
        student.role = User.Role.STUDENT
        student.set_password(student_password)
        student.save()

        categories = {
            "front-end": {
                "name": "Front-end",
                "description": "Interfaces web, responsividade e experi\u00eancia do usu\u00e1rio.",
            },
            "back-end": {
                "name": "Back-end",
                "description": "APIs, persist\u00eancia de dados e aplica\u00e7\u00f5es web.",
            },
            "design": {
                "name": "Design",
                "description": "Pesquisa, prototipa\u00e7\u00e3o e experi\u00eancia do usu\u00e1rio.",
            },
        }
        category_objects = {}

        for slug, data in categories.items():
            category_objects[slug], _ = Category.objects.update_or_create(
                slug=slug,
                defaults=data,
            )

        courses = [
            {
                "slug": "html-css-completo",
                "category": "front-end",
                "title": "HTML & CSS Completo",
                "summary": "Base essencial para construir interfaces web modernas.",
                "description": "Do HTML sem\u00e2ntico ao CSS responsivo com boas pr\u00e1ticas de acessibilidade.",
                "level": Course.Level.BEGINNER,
                "duration_hours": 40,
                "topics": [
                    "Introdu\u00e7\u00e3o ao HTML e CSS",
                    "HTML Sem\u00e2ntico",
                    "CSS Posicionamento e Layout",
                    "Flexbox na pr\u00e1tica",
                    "CSS Grid completo",
                    "Projeto Final Landing Page",
                ],
            },
            {
                "slug": "javascript-do-zero-ao-avancado",
                "category": "front-end",
                "title": "JavaScript do Zero ao Avan\u00e7ado",
                "summary": "Linguagem universal da web com DOM, eventos e APIs.",
                "description": "Aprenda JavaScript moderno com ES6+, async/await e manipula\u00e7\u00e3o do DOM.",
                "level": Course.Level.INTERMEDIATE,
                "duration_hours": 50,
                "topics": [
                    "Fundamentos do JavaScript",
                    "Fun\u00e7\u00f5es e Escopo",
                    "DOM e eventos",
                    "Fetch API e Promises",
                    "Projeto final",
                ],
            },
            {
                "slug": "react-typescript",
                "category": "front-end",
                "title": "React & TypeScript",
                "summary": "Componentes robustos, hooks e tipagem para interfaces.",
                "description": "Construa aplica\u00e7\u00f5es robustas com React, Hooks e TypeScript.",
                "level": Course.Level.ADVANCED,
                "duration_hours": 60,
                "topics": [
                    "Componentes e props",
                    "Hooks essenciais",
                    "TypeScript no React",
                    "Estado global",
                ],
            },
            {
                "slug": "node-js-express",
                "category": "back-end",
                "title": "Node.js & Express",
                "summary": "APIs REST profissionais com Node.js e Express.",
                "description": "Crie APIs REST profissionais com Node.js, Express e MongoDB.",
                "level": Course.Level.INTERMEDIATE,
                "duration_hours": 45,
                "topics": [
                    "Criando APIs REST",
                    "Rotas e middlewares",
                    "Autentica\u00e7\u00e3o",
                    "Persist\u00eancia de dados",
                ],
            },
            {
                "slug": "python-django",
                "category": "back-end",
                "title": "Python & Django",
                "summary": "Aplica\u00e7\u00f5es web completas com Python e Django.",
                "description": "Desenvolva aplica\u00e7\u00f5es web completas com Python e Django.",
                "level": Course.Level.INTERMEDIATE,
                "duration_hours": 48,
                "topics": [
                    "Models e migrations",
                    "Views e rotas",
                    "Django REST Framework",
                    "Deploy",
                ],
            },
            {
                "slug": "banco-de-dados-sql-nosql",
                "category": "back-end",
                "title": "Banco de Dados SQL & NoSQL",
                "summary": "Modelagem, consultas e bancos relacionais e documentais.",
                "description": "Domine PostgreSQL, MySQL e MongoDB para qualquer projeto.",
                "level": Course.Level.BEGINNER,
                "duration_hours": 38,
                "topics": [
                    "Modelagem de dados",
                    "Consultas SQL",
                    "PostgreSQL e MySQL",
                    "MongoDB na pr\u00e1tica",
                ],
            },
            {
                "slug": "figma-para-developers",
                "category": "design",
                "title": "Figma para Developers",
                "summary": "Prot\u00f3tipos, componentes e handoff para desenvolvimento.",
                "description": "Aprenda a criar prot\u00f3tipos e design systems profissionais.",
                "level": Course.Level.BEGINNER,
                "duration_hours": 30,
                "topics": [
                    "Interface do Figma",
                    "Componentes e estilos",
                    "Prot\u00f3tipos naveg\u00e1veis",
                    "Design handoff",
                ],
            },
            {
                "slug": "ui-ux-design-avancado",
                "category": "design",
                "title": "UI/UX Design Avan\u00e7ado",
                "summary": "Pesquisa, usabilidade e design systems em profundidade.",
                "description": "Aprofunde pesquisa, usabilidade e design systems.",
                "level": Course.Level.ADVANCED,
                "duration_hours": 42,
                "topics": [
                    "Pesquisa com usu\u00e1rios",
                    "Arquitetura da informa\u00e7\u00e3o",
                    "Prot\u00f3tipos no Figma",
                    "Design system",
                ],
            },
            {
                "slug": "tailwind-css-masterclass",
                "category": "front-end",
                "title": "Tailwind CSS Masterclass",
                "summary": "Interfaces modernas com utility-first CSS.",
                "description": "Estilize interfaces modernas com utility-first CSS.",
                "level": Course.Level.INTERMEDIATE,
                "duration_hours": 28,
                "topics": [
                    "Fundamentos utility-first",
                    "Layout responsivo",
                    "Componentes com Tailwind",
                    "Customiza\u00e7\u00e3o do tema",
                ],
            },
        ]

        for course_data in courses:
            topics = course_data["topics"]
            course, _ = Course.objects.update_or_create(
                slug=course_data["slug"],
                defaults={
                    "category": category_objects[course_data["category"]],
                    "instructor": teacher,
                    "title": course_data["title"],
                    "summary": course_data["summary"],
                    "description": course_data["description"],
                    "level": course_data["level"],
                    "duration_hours": course_data["duration_hours"],
                    "published": True,
                },
            )
            CourseEnrollment.objects.get_or_create(student=student, course=course)

            for module_position, topic in enumerate(topics, start=1):
                CourseModule.objects.update_or_create(
                    course=course,
                    position=module_position,
                    defaults={"title": topic},
                )

        self.stdout.write(self.style.SUCCESS("Dados de demonstracao criados/atualizados."))
        self.stdout.write("Professor: professor.cps@etec.sp.gov.br / SEED_TEACHER_PASSWORD")
        self.stdout.write("Aluno: aluno.cps@etec.sp.gov.br / SEED_STUDENT_PASSWORD")
