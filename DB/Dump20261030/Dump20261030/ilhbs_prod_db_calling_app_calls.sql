-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `calling_app_calls`
--

DROP TABLE IF EXISTS `calling_app_calls`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `calling_app_calls` (
  `namespace` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `call_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `owner_instance` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `caller_id` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL,
  `receiver_id` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `receiver_endpoint_id` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `call_state` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
  `call_json` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(3) NOT NULL,
  `expires_at` datetime(3) NOT NULL,
  PRIMARY KEY (`namespace`,`call_id`),
  KEY `calling_app_calls_caller` (`namespace`,`caller_id`,`call_state`,`expires_at`),
  KEY `calling_app_calls_receiver` (`namespace`,`receiver_id`,`call_state`,`expires_at`),
  KEY `calling_app_calls_owner` (`namespace`,`owner_instance`,`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:03
