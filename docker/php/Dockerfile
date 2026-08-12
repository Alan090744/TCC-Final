FROM php:8.3-cli-alpine

RUN docker-php-ext-install pdo_mysql

WORKDIR /app

COPY php /app/php
COPY docker/php/start.sh /usr/local/bin/cps-start-backend
COPY docker/php/uploads.ini /usr/local/etc/php/conf.d/cps-uploads.ini

RUN chmod +x /usr/local/bin/cps-start-backend \
    && mkdir -p /app/php/storage/private/videos

EXPOSE 8020

CMD ["cps-start-backend"]
