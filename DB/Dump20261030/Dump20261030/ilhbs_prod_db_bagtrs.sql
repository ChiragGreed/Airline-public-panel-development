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
-- Table structure for table `bagtrs`
--

DROP TABLE IF EXISTS `bagtrs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bagtrs` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `bagtag` bigint unsigned NOT NULL COMMENT 'bagtag',
  `oldlcn` bigint unsigned NOT NULL COMMENT 'Previous Baggage Location',
  `newlcn` bigint unsigned NOT NULL COMMENT 'New Baggage Location',
  `oldter` bigint unsigned NOT NULL COMMENT 'Previous Baggage Terminal',
  `newter` bigint unsigned NOT NULL COMMENT 'New Baggage Terminal',
  `remark` longtext COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'remark',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`uniqid`),
  KEY `bagtrs_cretby_foreign` (`cretby`),
  KEY `bagtrs_mdfyby_foreign` (`mdfyby`),
  KEY `bagtrs_oldlcn_foreign` (`oldlcn`),
  KEY `bagtrs_newlcn_foreign` (`newlcn`),
  KEY `bagtrs_oldter_foreign` (`oldter`),
  KEY `bagtrs_newter_foreign` (`newter`),
  KEY `bagtrs_bagtag_foreign` (`bagtag`),
  CONSTRAINT `bagtrs_bagtag_foreign` FOREIGN KEY (`bagtag`) REFERENCES `bagage` (`uniqid`),
  CONSTRAINT `bagtrs_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `bagtrs_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `bagtrs_newlcn_foreign` FOREIGN KEY (`newlcn`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `bagtrs_newter_foreign` FOREIGN KEY (`newter`) REFERENCES `termnl` (`uniqid`),
  CONSTRAINT `bagtrs_oldlcn_foreign` FOREIGN KEY (`oldlcn`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `bagtrs_oldter_foreign` FOREIGN KEY (`oldter`) REFERENCES `termnl` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:59
