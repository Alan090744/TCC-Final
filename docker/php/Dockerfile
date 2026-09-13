FROM php:8.3-fpm-alpine

RUN apk add --no-cache curl-dev ffmpeg nginx \
    && docker-php-ext-install curl opcache pdo_mysql

WORKDIR /app

COPY php /app/php
COPY docker/php/start.sh /usr/local/bin/cps-start-backend
COPY docker/php/uploads.ini /usr/local/etc/php/conf.d/cps-uploads.ini
COPY docker/php/opcache.ini /usr/local/etc/php/conf.d/cps-opcache.ini
COPY docker/php/php-fpm.conf /usr/local/etc/php-fpm.d/zz-cps-academy.conf
COPY docker/php/nginx.conf /etc/nginx/nginx.conf

RUN chmod +x /usr/local/bin/cps-start-backend \
    && mkdir -p /app/php/storage/private/videos /run/nginx

EXPOSE 8020

CMD ["cps-start-backend"]
